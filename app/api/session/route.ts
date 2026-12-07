import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createSession, sessionCookie, validSession } from '@/lib/auth';
import { redis } from '@/lib/store';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) { return NextResponse.json({ authenticated: validSession(request) }); }
export async function POST(request: NextRequest) {
 if(!process.env.ADMIN_PASSWORD||!process.env.CRON_SECRET)return NextResponse.json({error:'Operator login is not configured. Check ADMIN_PASSWORD and CRON_SECRET in Vercel.'},{status:503});
 const body=await request.json().catch(()=>({})) as {password?:string};
 const supplied=typeof body.password==='string'?Buffer.from(body.password):Buffer.alloc(0);
 const expected=Buffer.from(process.env.ADMIN_PASSWORD);
 const valid=supplied.length===expected.length&&timingSafeEqual(supplied,expected);
 const ip=(request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64),rateKey='zero:login:'+ip;
 try{
  if(!valid){const attempts=await redis().incr(rateKey);if(attempts===1)await redis().expire(rateKey,15*60);if(attempts>8)return NextResponse.json({error:'Too many login attempts. Try again in 15 minutes.'},{status:429});}
  else await redis().del(rateKey);
 }catch{return NextResponse.json({error:'Login protection is temporarily unavailable because Redis cannot be reached. Check the Upstash environment variables.'},{status:503});}
 if(!valid)return NextResponse.json({error:'Invalid password.'},{status:401});
 const response=NextResponse.json({ok:true});
 response.cookies.set(sessionCookie,createSession(),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*12});
 return response;
}
export async function DELETE(){
 const response=NextResponse.json({ok:true});
 response.cookies.set(sessionCookie,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});
 return response;
}
