import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {redis} from '@/lib/store';
import {isAuthorized} from '@/lib/auth';
import {sendOptInFollowup} from '@/lib/optin-followup';
export const runtime='nodejs';
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f0-9]{32}$/.test(id))return NextResponse.json({error:'Not found'},{status:404});
 const db=redis(),experiment=await db.get<Record<string,unknown>>('zero:validation:'+id);
 if(!experiment)return NextResponse.json({error:'Not found'},{status:404});
 if(isAuthorized(_request)){
  const rows=await db.lrange<string>('zero:validation:leads:'+id,0,499);
  const leads=rows.map(row=>typeof row==='string'?JSON.parse(row):row);
  return NextResponse.json({experiment,leads});
 }
 return NextResponse.json({experiment:{id:experiment.id,title:experiment.title,description:experiment.description,targetBuyer:experiment.targetBuyer,priceUsd:experiment.priceUsd,priceEur:experiment.priceEur}});
}
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f0-9]{32}$/.test(id))return NextResponse.json({error:'Not found'},{status:404});
 const db=redis(),experiment=await db.get<Record<string,unknown>>('zero:validation:'+id);if(!experiment)return NextResponse.json({error:'Not found'},{status:404});
 let body:{email?:string;role?:string;problem?:string;willingness?:string;consent?:boolean}={};try{body=await request.json();}catch{return NextResponse.json({error:'Invalid response'},{status:400});}
 const email=(body.email??'').trim().toLowerCase(),willingness=(body.willingness??'').trim(),role=(body.role??'').trim().slice(0,160),problem=(body.problem??'').trim().slice(0,1000);
 if((email.length>0&&!/^\S+@\S+\.\S+$/.test(email))||!['yes','maybe','no'].includes(willingness))return NextResponse.json({error:'Use a valid email address if you choose to enter one.'},{status:400});
 const ipHash=createHash('sha256').update((request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64)).digest('hex').slice(0,24),rate='zero:validation:rate:'+id+':'+ipHash;
 const n=await db.incr(rate);if(n===1)await db.expire(rate,3600);if(n>5)return NextResponse.json({error:'Too many submissions. Try again later.'},{status:429});
 const key='zero:validation:leads:'+id;
 const contactEmail=body.consent===true?email:'';
 const lead={id:crypto.randomUUID(),email:contactEmail,role,problem,willingness,consent:Boolean(contactEmail),consentedAt:contactEmail?new Date().toISOString():null,createdAt:new Date().toISOString()};
 await db.lpush(key,JSON.stringify(lead));await db.ltrim(key,0,499);
 const rows=await db.lrange<string>(key,0,499);
 const responses=rows.map(row=>typeof row==='string'?JSON.parse(row) as {willingness?:string}:row as unknown as {willingness?:string});
 const yes=responses.filter(item=>item.willingness==='yes').length,maybe=responses.filter(item=>item.willingness==='maybe').length,no=responses.filter(item=>item.willingness==='no').length;
 const orderIds=await db.lrange<string>('zero:orders',0,199);
 const orders=await Promise.all(orderIds.map(orderId=>db.get<Record<string,unknown>>('zero:order:'+orderId)));
 const paidOrders=orders.filter(order=>order&&order.productId===experiment.productId&&order.deliveryStatus==='sent').length;
 const decision=paidOrders>0?'paid_demand_observed':responses.length>=5&&yes/responses.length>=0.4?'promising_interest_requires_paid_pilot':responses.length>=5?'revise_or_stop_before_more_build':'collecting_interest';
 await db.set('zero:validation:'+id,JSON.stringify({...experiment,leadCount:responses.length,willingness:{yes,maybe,no},paidOrders,decision,updatedAt:new Date().toISOString()}),{ex:60*60*24*180});
 const followup=contactEmail?await sendOptInFollowup({experimentId:id,productId:String(experiment.productId??''),email:contactEmail,productTitle:String(experiment.title??'Product preview'),requestOrigin:request.nextUrl.origin}):{sent:false as const,reason:'not_requested' as const};
 return NextResponse.json({ok:true,message:'Thanks. Your feedback was recorded. No payment has been taken.',followup:followup.sent?'sent':followup.reason,metrics:{responses:responses.length,yes,maybe,no,paidOrders,decision}});
}
