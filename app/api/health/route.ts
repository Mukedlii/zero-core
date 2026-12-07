import { NextResponse } from 'next/server';
import { missingEnv, config } from '@/lib/config';
import { redis } from '@/lib/store';
export const runtime='nodejs';
export async function GET(){
 const missing=missingEnv();let storage='unavailable';
 try{await redis().ping();storage='connected';}catch{missing.push('Upstash Redis connectivity');}
 const ready=missing.length===0&&storage==='connected';
 return NextResponse.json({status:ready?'ready':'needs_setup',missing,storage,app:'ZERO CORE',version:'0.2.0',dailySpendLimitUsd:config.dailySpendLimitUsd,operatorLoginConfigured:Boolean(process.env.ADMIN_PASSWORD&&process.env.CRON_SECRET),commerce:{stripeConfigured:Boolean(process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_WEBHOOK_SECRET),cryptoConfigured:Boolean(process.env.NOWPAYMENTS_API_KEY&&process.env.NOWPAYMENTS_IPN_SECRET),emailConfigured:Boolean(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM),appUrlConfigured:Boolean(process.env.APP_URL)}});
}
