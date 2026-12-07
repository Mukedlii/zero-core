import { NextResponse } from 'next/server';
import { missingEnv, commerceReadiness, config } from '@/lib/config';
import { redis } from '@/lib/store';
export const runtime='nodejs';
export async function GET(){
 const missing=missingEnv();let storage='unavailable';
 try{await redis().ping();storage='connected';}catch{missing.push('Upstash Redis connectivity');}
 const ready=missing.length===0&&storage==='connected';
 return NextResponse.json({status:ready?'ready':'needs_setup',missing,storage,app:'ZERO CORE',version:'0.2.0',dailySpendLimitUsd:config.dailySpendLimitUsd,productDailySpendLimitUsd:config.productDailySpendLimitUsd,operatorLoginConfigured:Boolean(process.env.ADMIN_PASSWORD&&process.env.CRON_SECRET),aiMode:process.env.AI_GATEWAY_API_KEY?'gateway':process.env.OPENAI_API_KEY?'openai_direct':'zero_cost_heuristic',commerce:commerceReadiness()});
}
