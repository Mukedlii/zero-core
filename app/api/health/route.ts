import { NextResponse } from 'next/server';
import { missingEnv, config } from '@/lib/config';
export const runtime = 'nodejs';
export async function GET() {
  const missing = missingEnv();
  return NextResponse.json({ status: missing.length ? 'needs_setup' : 'ready', missing, app: 'ZERO CORE', version: '0.1.0', dailySpendLimitUsd: config.dailySpendLimitUsd, operatorLoginConfigured: Boolean(process.env.ADMIN_PASSWORD) });
}
