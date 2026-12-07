import { NextRequest, NextResponse } from 'next/server';
import { getDailySpend, getDailyProductSpend, getRuns } from '@/lib/store';
import { getOpportunityPipeline } from '@/lib/autonomy';
import { config, missingEnv } from '@/lib/config';
import { isAuthorized } from '@/lib/auth';
import { listProducts } from '@/lib/products';
import { getValidationExperiments } from '@/lib/venture-cycle';
import { listMarketingResources } from '@/lib/marketing';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const [runs, researchSpend, productSpend, pipeline, products, experiments, marketingResources] = await Promise.all([getRuns(), getDailySpend(), getDailyProductSpend(), getOpportunityPipeline(), listProducts(), getValidationExperiments(), listMarketingResources()]);
    return NextResponse.json({ runs, spend: researchSpend + productSpend, researchSpend, productSpend, productDailyLimit: config.productDailySpendLimitUsd, pipeline, products, experiments, marketingResources, dailyLimit: config.dailySpendLimitUsd, missing: missingEnv() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Storage unavailable' }, { status: 503 });
  }
}
