import { createHash } from 'node:crypto';
import { redis } from './store';

export type OpportunityStage = 'research_qualified' | 'validation_ready' | 'validation_running' | 'build_ready' | 'approval_required' | 'building' | 'launch_ready' | 'live' | 'rejected';
export type OpportunityRecord = {
  id: string; name: string; stage: OpportunityStage; score: number;
  customer: string; problem: string; solution: string; monetization: string;
  risk: string; evidence: { title: string; url: string; snippet: string }[];
  nextActions: string[]; approvalRequired: boolean; createdAt: string; updatedAt: string;
};
const PIPELINE_KEY = 'zero:opportunities';
const MAX_PIPELINE = 100;

export async function registerOpportunities(ideas: Awaited<ReturnType<typeof import('./research').runResearch>>['ideas']) {
  const db = redis();
  const created: OpportunityRecord[] = [];
  for (const idea of ideas.slice(0, 8)) {
    const independentSources = new Set(idea.evidence.map((item) => item.source?.split(' (')[0] ?? new URL(item.url).hostname)).size;
    // Broad heuristic topic labels are hypotheses, not qualified opportunities.
    // Require at least two independent source providers before creating a venture record.
    if (idea.risk.toLowerCase().includes('heuristic') || idea.totalScore < 40 || idea.evidence.length < 2 || independentSources < 2) continue;
    const id = createHash('sha256').update(idea.name.trim().toLowerCase()).digest('hex').slice(0, 16);
    const key = 'zero:opportunity:' + id;
    const existing = await db.get<OpportunityRecord>(key);
    const now = new Date().toISOString();
    const record: OpportunityRecord = {
      id, name: idea.name, stage: existing?.stage ?? 'research_qualified',
      score: idea.totalScore, customer: idea.customer, problem: idea.problem,
      solution: idea.solution, monetization: idea.monetization, risk: idea.risk,
      evidence: idea.evidence, approvalRequired: true,
      nextActions: [
        'Verify the strongest demand signals using independent sources',
        'Check competitors, pricing and platform/API terms',
        'Create a low-cost validation experiment and measurable success criteria',
        'Prepare a product specification and implementation estimate',
      ],
      createdAt: existing?.createdAt ?? now, updatedAt: now,
    };
    await db.set(key, JSON.stringify(record), { ex: 60 * 60 * 24 * 180 });
    if (!existing) { await db.lpush(PIPELINE_KEY, id); created.push(record); }
  }
  await db.ltrim(PIPELINE_KEY, 0, MAX_PIPELINE - 1);
  return { created, pipeline: await getOpportunityPipeline() };
}

export async function getOpportunityPipeline(): Promise<OpportunityRecord[]> {
  const db = redis();
  const ids = await db.lrange<string>(PIPELINE_KEY, 0, 49);
  if (!ids.length) return [];
  const records = await Promise.all(ids.map((id) => db.get<OpportunityRecord>('zero:opportunity:' + id)));
  return records.filter((record): record is OpportunityRecord => Boolean(record));
}
