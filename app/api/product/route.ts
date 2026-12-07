import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import { isAuthorized } from '@/lib/auth';
import { config } from '@/lib/config';
import { getOpportunityPipeline } from '@/lib/autonomy';
import { saveProduct, listProducts } from '@/lib/products';
import { redis } from '@/lib/store';
export const runtime = 'nodejs';
export const maxDuration = 60;
const openai = createOpenAI({ apiKey: process.env.AI_GATEWAY_API_KEY, baseURL: 'https://ai-gateway.vercel.sh/v1' });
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
export async function POST(request:NextRequest){
 if(!isAuthorized(request)) return NextResponse.json({error:'Unauthorized'},{status:401});
 if(!process.env.AI_GATEWAY_API_KEY) return NextResponse.json({error:'AI_GATEWAY_API_KEY is missing'},{status:503});
 let body:{opportunityId?:string}={}; try{body=await request.json();}catch{return NextResponse.json({error:'Invalid JSON body'},{status:400});}
 if(!body.opportunityId || !/^[a-f0-9]{16}$/.test(body.opportunityId)) return NextResponse.json({error:'A valid opportunityId is required'},{status:400});
 const db=redis(), lockKey='zero:product:lock:'+body.opportunityId, lock=randomUUID();
 const acquired=await db.set(lockKey,lock,{nx:true,ex:300});
 if(acquired!=='OK') return NextResponse.json({error:'Product generation already running for this opportunity'},{status:409});
 try{
  const opportunity=(await getOpportunityPipeline()).find(item=>item.id===body.opportunityId);
  if(!opportunity) return NextResponse.json({error:'Opportunity not found'},{status:404});
  const spendKey='zero:product-spend:'+new Date().toISOString().slice(0,10);
  const spend=Number(await db.get(spendKey)??0);
  const limit=Math.min(config.dailySpendLimitUsd,Number(process.env.PRODUCT_DAILY_LIMIT_USD??1));
  if(spend+0.15>limit) return NextResponse.json({error:'Daily product-generation budget reached'},{status:429});
  await db.incrbyfloat(spendKey,0.15); await db.expire(spendKey,172800);
  const {object}=await generateObject({
   model:openai(config.model),schema,
   system:'You are a senior micro-SaaS and digital-product studio. Create an original, genuinely useful, narrow digital product that can be delivered instantly. Never fabricate customer testimonials, market validation, integrations, credentials, legal compliance or guaranteed outcomes. Make the delivery content substantial and usable, not an outline. Sales copy must be honest and specific. Do not copy copyrighted works. Avoid regulated medical, legal, investment or financial advice. Acquisition must be consent-based and non-spam. Price conservatively for a first sale. Include assumptions and legal checks.',
   prompt:'Create a complete first-sale-ready digital product package from this opportunity. Opportunity: '+JSON.stringify(opportunity)+'. Output: a product name, clear positioning, price in USD/EUR, sales page, complete customer deliverable content, FAQs, low-cost acquisition steps and validation checklist. The product should solve the described problem with an immediately usable template, playbook, calculator specification or workflow kit. Make the delivery content independently useful and specific.'
  });
  const now=new Date().toISOString();
  const product={...object,id:randomUUID().replace(/-/g,''),opportunityId:opportunity.id,status:'draft' as const,createdAt:now,updatedAt:now};
  await saveProduct(product);
  return NextResponse.json({ok:true,product,notice:'Draft created. It is not published and cannot accept payments until Stripe and email delivery are configured.'});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Product generation failed'},{status:500});}
 finally{const current=await db.get<string>(lockKey);if(current===lock)await db.del(lockKey);}
}
