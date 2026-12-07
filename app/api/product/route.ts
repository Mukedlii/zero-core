import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { generateObject } from 'ai';
import { z } from 'zod';
import { isAuthorized } from '@/lib/auth';
import { aiProviderConfigured, aiModel, openai } from '@/lib/ai-provider';
import { reserveProductBudget } from '@/lib/product-budget';
import { getOpportunityPipeline } from '@/lib/autonomy';
import { saveProduct, listProducts } from '@/lib/products';
import { redis } from '@/lib/store';
export const runtime = 'nodejs';
export const maxDuration = 60;
const schema = z.object({
 title:z.string().min(3).max(100), description:z.string().min(30).max(500),
 targetBuyer:z.string().min(10).max(300), priceUsd:z.number().min(5).max(500),
 priceEur:z.number().min(5).max(500), deliverables:z.array(z.string().min(3)).min(3).max(12),
 salesPageMarkdown:z.string().min(300).max(12000),
 deliveryContent:z.string().min(500).max(24000),
 faq:z.array(z.object({question:z.string(),answer:z.string()})).min(3).max(8),
 acquisitionPlan:z.array(z.string()).min(3).max(8),
 validationChecklist:z.array(z.string()).min(3).max(8),
 legalNotes:z.array(z.string()).min(2).max(6)
});
export async function GET(request:NextRequest){
 if(!isAuthorized(request)) return NextResponse.json({error:'Unauthorized'},{status:401});
 try{return NextResponse.json({products:await listProducts()});}
 catch{return NextResponse.json({error:'Product storage unavailable'},{status:503});}
}
function makeFreeDraft(opportunity:{name:string;customer:string;problem:string;solution:string;monetization:string}) {
 const title=opportunity.name.slice(0,100);
 const description='A focused starter toolkit designed to help '+opportunity.customer+'. It addresses: '+opportunity.problem;
 const steps=[
  'Define the exact recurring task and the current manual process.',
  'Record the inputs, decision points, exceptions and desired output.',
  'Use the included workflow worksheet to map the task from start to finish.',
  'Run the workflow on three real examples and record time saved, errors and blockers.',
  'Revise the checklist from observed results before using it operationally.'
 ];
 const deliveryContent='# '+title+' — Starter Toolkit\n\n## Who this is for\n'+opportunity.customer+'\n\n## Problem to solve\n'+opportunity.problem+'\n\n## Proposed workflow\n'+opportunity.solution+'\n\n## Implementation steps\n'+steps.map((s,i)=>(i+1)+'. '+s).join('\n')+'\n\n## Workflow worksheet\n- Trigger:\n- Required inputs:\n- Current steps:\n- Decision points:\n- Exceptions:\n- Expected output:\n- Owner:\n- Completion criteria:\n\n## Pilot measurement\nFor each of three real cases, record baseline time, new time, error count, completion rate and user feedback. Do not claim savings until measured.\n\n## 7-day pilot\nDay 1: document baseline. Days 2–3: run the workflow on sample cases. Day 4: record failures. Day 5: revise. Days 6–7: repeat and compare.\n\n## Limitations\nThis is a validation-stage toolkit, not proven software or a guarantee of results. Adapt it to your process and verify all outputs.';
 return {
  title,description,targetBuyer:opportunity.customer,priceUsd:19,priceEur:17,
  deliverables:['Workflow mapping worksheet','Implementation checklist','Three-case pilot tracker','7-day validation plan'],
  salesPageMarkdown:'# '+title+'\n\n'+description+'\n\n## What is included\n'+steps.map(s=>'- '+s).join('\n')+'\n\n## Important\nThis is an early validation-stage toolkit. No customer results or performance claims are implied.',
  deliveryContent,faq:[
   {question:'Is this proven software?',answer:'No. This is a practical starter toolkit for testing the workflow.'},
   {question:'Are results guaranteed?',answer:'No. Measure outcomes in your own process before relying on it.'},
   {question:'Who is it for?',answer:opportunity.customer}
  ],
  acquisitionPlan:['Publish only after operator approval.','Invite a small, relevant group to review the workflow; do not send unsolicited bulk messages.','Offer a clearly disclosed pilot and ask for candid feedback.'],
  validationChecklist:['Interview at least five target buyers.','Ask what they use now and what it costs them.','Ask for a paid pilot commitment; do not count compliments as demand.','Record objections, conversion and refunds honestly.'],
  legalNotes:['Verify rights to all included material and data.','Confirm applicable consumer, privacy, tax and invoicing obligations before selling.','Do not claim validated demand, guaranteed savings or customer testimonials without evidence.']
 };
}
export async function POST(request:NextRequest){
 if(!isAuthorized(request)) return NextResponse.json({error:'Unauthorized'},{status:401});
 let body:{opportunityId?:string}={}; try{body=await request.json();}catch{return NextResponse.json({error:'Invalid JSON body'},{status:400});}
 if(!body.opportunityId || !/^[a-f0-9]{16}$/.test(body.opportunityId)) return NextResponse.json({error:'A valid opportunityId is required'},{status:400});
 const db=redis(), lockKey='zero:product:lock:'+body.opportunityId, lock=randomUUID();
 const acquired=await db.set(lockKey,lock,{nx:true,ex:300});
 if(acquired!=='OK') return NextResponse.json({error:'Product generation already running for this opportunity'},{status:409});
 try{
  const opportunity=(await getOpportunityPipeline()).find(item=>item.id===body.opportunityId);
  if(!opportunity) return NextResponse.json({error:'Opportunity not found'},{status:404});
  const independentSources = new Set(opportunity.evidence.map(item => item.source?.split(' (')[0] ?? new URL(item.url).hostname)).size;
  if (opportunity.risk.toLowerCase().includes('heuristic') || opportunity.evidence.length < 2 || independentSources < 2) {
    return NextResponse.json({error:'This opportunity has not passed the independent-evidence threshold. Run fresh research before creating a product.'},{status:409});
  }
  let object: z.infer<typeof schema>, generationMode:'ai'|'free_template'='free_template';
  if(aiProviderConfigured){
   try {
    const reservation=await reserveProductBudget(0.15);
    if(reservation){
     try{
      const generated=await generateObject({model:openai(aiModel),schema,
       system:'Create an original and useful validation-stage digital product. Never fabricate customer validation, testimonials, integrations or guaranteed outcomes. Make delivery content practical and substantial. Avoid regulated advice, copyright infringement and spam.',
       prompt:'Create a complete digital product draft from this opportunity. Clearly disclose unvalidated assumptions. Opportunity: '+JSON.stringify(opportunity)+'. Include worksheets, checklists and a usable pilot plan.',maxOutputTokens:5000});
      object=generated.object; generationMode='ai';
     }catch(error){await reservation.release();throw error;}
    } else object=makeFreeDraft(opportunity);
   } catch { object=makeFreeDraft(opportunity); }
  } else object=makeFreeDraft(opportunity);
  const now=new Date().toISOString();
  const product={...object,id:randomUUID().replace(/-/g,''),opportunityId:opportunity.id,status:'draft' as const,createdAt:now,updatedAt:now};
  await saveProduct(product);
  return NextResponse.json({ok:true,product,generationMode,notice:'Draft saved. It is not published. Buyer validation requires real opt-in responses; no demand or revenue is claimed.'});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Product generation failed'},{status:500});}
 finally{const current=await db.get<string>(lockKey);if(current===lock)await db.del(lockKey);}
}
