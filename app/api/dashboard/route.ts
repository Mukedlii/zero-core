import { NextRequest, NextResponse } from 'next/server';
import { getDailySpend, getRuns } from '@/lib/store';
import { getOpportunityPipeline } from '@/lib/autonomy';
import { config, missingEnv } from '@/lib/config';
import { isAuthorized } from '@/lib/auth';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const [runs, spend, pipeline] = await Promise.all([getRuns(), getDailySpend(), getOpportunityPipeline()]);
    return NextResponse.json({ runs, spend, pipeline, dailyLimit: config.dailySpendLimitUsd, missing: missingEnv() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Storage unavailable' }, { status: 503 });
  }
}
