import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { missingEnv } from '@/lib/config';
import { isAuthorized } from '@/lib/auth';
import { runResearch } from '@/lib/research';
import { redis, saveRun, type RunRecord } from '@/lib/store';
import { notifyTelegram } from '@/lib/notify';
export const runtime = 'nodejs';
export const maxDuration = 60;
async function execute(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const missing = missingEnv();
  if (missing.length) return NextResponse.json({ error: 'Configuration incomplete', missing }, { status: 503 });
  const startedAt = new Date().toISOString(), id = randomUUID();
  const lock = await redis().set('zero:runlock', id, { nx: true, ex: 180 });
  if (lock !== 'OK') return NextResponse.json({ error: 'A research run is already in progress.' }, { status: 409 });
  try {
    const result = await runResearch();
    const run: RunRecord = {
      id, startedAt, finishedAt: new Date().toISOString(), status: 'completed',
      searches: result.searches, ideas: result.ideas, estimatedCostUsd: result.estimatedCostUsd,
      evidenceCount: result.evidenceCount, sourcesUsed: result.sourcesUsed, sources: result.sources,
    };
    await saveRun(run);
    const top = result.ideas.slice(0, 3).map((idea, i) => `${i + 1}. ${idea.name} — ${idea.totalScore}/100\n${idea.customer}: ${idea.solution}`).join('\n\n');
    await notifyTelegram(`ZERO CORE • Kutatási jelentés\n${new Date().toLocaleString('hu-HU')}\n\nAktív források: ${result.sourcesUsed.join(', ')}\nBizonyítékok: ${result.evidenceCount}\n\n${top || 'Nem találtunk elég erős lehetőséget.'}\n\nKutatások: ${result.searches} | becsült AI-keret: $${result.estimatedCostUsd.toFixed(3)}`);
    return NextResponse.json({ ok: true, run });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const failed: RunRecord = { id, startedAt, finishedAt: new Date().toISOString(), status: 'failed', searches: 0, ideas: [], estimatedCostUsd: 0, error: message };
    try { await saveRun(failed); } catch { /* Preserve original failure. */ }
    try { await notifyTelegram(`ZERO CORE hiba: ${message}`); } catch { /* Best effort. */ }
    return NextResponse.json({ ok: false, error: message, runId: id }, { status: 500 });
  } finally {
    const db = redis(), current = await db.get<string>('zero:runlock');
    if (current === id) await db.del('zero:runlock');
  }
}
export async function POST(request: NextRequest) { return execute(request); }
export async function GET(request: NextRequest) { return execute(request); }
