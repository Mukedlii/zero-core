import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isAuthorized } from '@/lib/auth';
import { missingEnv } from '@/lib/config';
import { runResearch } from '@/lib/research';
import { redis, saveRun, type RunRecord } from '@/lib/store';
import { registerOpportunities } from '@/lib/autonomy';
import { buildValidationAsset } from '@/lib/venture-cycle';
import { notifyTelegram } from '@/lib/notify';
import { publishSocialLaunch } from '@/lib/social-publish';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// One bounded daily cycle: research -> qualify -> create one product -> discover public acquisition channels -> publish a consent-based validation page.
// It never sends unsolicited messages, spends on ads, or claims unverified revenue.
async function execute(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const missing = missingEnv();
  if (missing.length) return NextResponse.json({ error: 'Configuration incomplete', missing }, { status: 503 });
  const id = randomUUID();
  const startedAt = new Date().toISOString();
  const db = redis();
  const lock = await db.set('zero:agent:lock', id, { nx: true, ex: 900 });
  if (lock !== 'OK') return NextResponse.json({ error: 'An autonomous cycle is already running.' }, { status: 409 });
  try {
    const appUrl = (process.env.APP_URL || request.nextUrl.origin).replace(/\/$/, '');
    const research = await runResearch();
    const result = await registerOpportunities(research.ideas);
    const ranked = result.pipeline.filter(item => {
      const independentSources = new Set(item.evidence.map(source => source.url ? new URL(source.url).hostname : source.title)).size;
      return item.score >= 40 && !item.risk.toLowerCase().includes('heuristic') && item.evidence.length >= 2 && independentSources >= 2;
    }).sort((a, b) => b.score - a.score);
    let candidate = null as (typeof ranked)[number] | null;
    for (const item of ranked) {
      const productId = await db.get<string>('zero:product:opportunity:' + item.id);
      const validationId = productId ? await db.get<string>('zero:validation:product:' + productId) : null;
      const experiment = validationId ? await db.get<Record<string, unknown>>('zero:validation:' + validationId) : null;
      if (experiment?.decision === 'revise_or_stop_before_more_build') continue;
      candidate = item;
      break;
    }
    let venture: Awaited<ReturnType<typeof buildValidationAsset>> | null = null;
    if (candidate) {
      venture = await buildValidationAsset(candidate);
    }
    const socialPosts = venture ? await publishSocialLaunch(venture.product, appUrl + venture.validationUrl) : [];
    const run: RunRecord = {
      id, startedAt, finishedAt: new Date().toISOString(), status: 'completed',
      searches: research.searches, ideas: research.ideas, estimatedCostUsd: research.estimatedCostUsd,
      evidenceCount: research.evidenceCount, sourcesUsed: research.sourcesUsed, sources: research.sources,
    };
    await saveRun(run);
    const lines = [
      'ZERO CORE • AUTONOMOUS VENTURE CYCLE',
      new Date().toLocaleString('hu-HU'),
      'Research sources: ' + research.sourcesUsed.join(', '),
      'Evidence signals: ' + research.evidenceCount,
      'New qualified opportunities: ' + result.created.length,
      'Pipeline total: ' + result.pipeline.length,
      ...result.created.slice(0, 3).map((item, index) => (index + 1) + '. ' + item.name + ' — ' + item.score + '/100'),
      venture ? 'Product: ' + venture.product.title + (venture.createdProduct ? ' (created)' : ' (existing)') : 'No opportunity passed the minimum score.',
      venture ? 'Validation page: ' + appUrl + venture.validationUrl : '',
      venture ? 'Public marketplace: ' + appUrl + '/marketplace' : '',
      ...(venture?.marketingResources ?? []).map(resource => 'Published resource: ' + appUrl + '/resources/' + resource.productId + '/' + resource.slug),
      venture ? 'Buyer signals: ' + venture.experiment.leadCount + ' responses; paid orders: ' + venture.experiment.paidOrders + '; decision: ' + venture.experiment.decision : '',
      venture ? 'Public acquisition research links discovered: ' + venture.acquisitionTargets.length : '',
      ...socialPosts.map(post => 'Social ' + post.platform + ': ' + post.status + (post.url ? ' — ' + post.url : post.reason ? ' (' + post.reason + ')' : '')),
      'No unsolicited outreach, community posting or ad spend was performed. Owner-account launch posts were attempted only where credentials are configured.',
    ].filter(Boolean);
    await notifyTelegram(lines.join('\n'));
    return NextResponse.json({
      ok: true, run, created: result.created, pipeline: result.pipeline,
      venture: venture ? {
        product: venture.product, experiment: venture.experiment,
        validationUrl: appUrl + venture.validationUrl,
        salesUrl: appUrl + venture.salesUrl,
        acquisitionTargets: venture.acquisitionTargets,
        marketingResources: venture.marketingResources,
        socialPosts,
        createdProduct: venture.createdProduct, createdExperiment: venture.createdExperiment,
      } : null,
      autonomy: {
        stage: venture ? 'product_and_validation_page_created' : 'research_and_qualification',
        next: venture ? 'share validation page with relevant buyers; review real responses and paid pilot commitments' : 'wait for stronger evidence',
        externalActionsRequireApproval: true,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const failed: RunRecord = { id, startedAt, finishedAt: new Date().toISOString(), status: 'failed', searches: 0, ideas: [], estimatedCostUsd: 0, error: message };
    try { await saveRun(failed); } catch { /* preserve original failure */ }
    try { await notifyTelegram('ZERO CORE agent error: ' + message); } catch { /* best effort */ }
    return NextResponse.json({ ok: false, error: message, runId: id }, { status: 500 });
  } finally {
    const current = await db.get<string>('zero:agent:lock');
    if (current === id) await db.del('zero:agent:lock');
  }
}
export async function GET(request: NextRequest) { return execute(request); }
export async function POST(request: NextRequest) { return execute(request); }
