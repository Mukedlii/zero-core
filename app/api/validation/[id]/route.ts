import {NextRequest,NextResponse} from 'next/server';
import {redis} from '@/lib/store';
import {isAuthorized} from '@/lib/auth';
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
 if(!/^\S+@\S+\.\S+$/.test(email)||!['yes','maybe','no'].includes(willingness)||body.consent!==true)return NextResponse.json({error:'Valid email and explicit contact consent are required'},{status:400});
 const ip=(request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64),rate='zero:validation:rate:'+id+':'+ip;
 const n=await db.incr(rate);if(n===1)await db.expire(rate,3600);if(n>5)return NextResponse.json({error:'Too many submissions. Try again later.'},{status:429});
 const key='zero:validation:leads:'+id;
 const lead={id:crypto.randomUUID(),email,role,problem,willingness,consent:true,consentedAt:new Date().toISOString(),createdAt:new Date().toISOString()};
 await db.lpush(key,JSON.stringify(lead));await db.ltrim(key,0,499);
 return NextResponse.json({ok:true,message:'Thanks. Your interest was recorded. No payment has been taken.'});
}
