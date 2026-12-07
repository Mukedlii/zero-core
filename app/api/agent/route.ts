import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isAuthorized } from '@/lib/auth';
import { missingEnv } from '@/lib/config';
import { runResearch } from '@/lib/research';
import { redis, saveRun, type RunRecord } from '@/lib/store';
import { registerOpportunities } from '@/lib/autonomy';
import { notifyTelegram } from '@/lib/notify';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Bounded autonomous cycle. Publishing, spending and customer contact remain approval-gated.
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
    const research = await runResearch();
    const result = await registerOpportunities(research.ideas);
    const run: RunRecord = {
      id, startedAt, finishedAt: new Date().toISOString(), status: 'completed',
      searches: research.searches, ideas: research.ideas, estimatedCostUsd: research.estimatedCostUsd,
      evidenceCount: research.evidenceCount, sourcesUsed: research.sourcesUsed, sources: research.sources,
    };
    await saveRun(run);
    const lines = [
      'ZERO CORE • AUTONOMOUS CYCLE',
      new Date().toLocaleString('hu-HU'),
      'Aktív források: ' + research.sourcesUsed.join(', '),
      'Ellenőrzött jelek: ' + research.evidenceCount,
      'Új lehetőségek: ' + result.created.length,
      'Pipeline összesen: ' + result.pipeline.length,
      ...result.created.slice(0, 3).map((item, index) => (index + 1) + '. ' + item.name + ' — ' + item.score + '/100'),
      'Külső publikálás, költés és ügyfélmegkeresés jóváhagyáshoz kötött.',
    ];
    await notifyTelegram(lines.join('\n'));
    return NextResponse.json({
      ok: true, run, created: result.created, pipeline: result.pipeline,
      autonomy: { stage: 'research_and_qualification', next: 'validation_and_product_specification', externalActionsRequireApproval: true },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const failed: RunRecord = { id, startedAt, finishedAt: new Date().toISOString(), status: 'failed', searches: 0, ideas: [], estimatedCostUsd: 0, error: message };
    try { await saveRun(failed); } catch { /* preserve original failure */ }
    try { await notifyTelegram('ZERO CORE agent hiba: ' + message); } catch { /* best effort */ }
    return NextResponse.json({ ok: false, error: message, runId: id }, { status: 500 });
  } finally {
    const current = await db.get<string>('zero:agent:lock');
    if (current === id) await db.del('zero:agent:lock');
  }
}
export async function GET(request: NextRequest) { return execute(request); }
export async function POST(request: NextRequest) { return execute(request); }
