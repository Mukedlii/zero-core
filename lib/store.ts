import { Redis } from '@upstash/redis';
let client: Redis | null = null;
export function redis() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) throw new Error('Upstash Redis is not configured.');
  client ??= new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN });
  return client;
}
export type ResearchSourceStatus = { source: string; enabled: boolean; ok: boolean; results: number; errors?: string[] };
export type RunRecord = {
  id: string; startedAt: string; finishedAt: string; status: 'completed' | 'failed';
  searches: number; ideas: Idea[]; estimatedCostUsd: number; error?: string;
  evidenceCount?: number; sourcesUsed?: string[]; sources?: ResearchSourceStatus[];
};
export type Idea = {
  name: string; customer: string; problem: string; solution: string; monetization: string;
  demandScore: number; competitionScore: number; feasibilityScore: number; marginScore: number;
  risk: string; validationPlan: string; evidence: { title: string; url: string; snippet: string; source?: string; query?: string; publishedAt?: string; signal?: { points?: number; comments?: number; stars?: number } }[];
  totalScore: number;
};
export async function saveRun(run: RunRecord) {
  const db = redis();
  await db.lpush('zero:runs', JSON.stringify(run));
  await db.ltrim('zero:runs', 0, 49);
  await db.set(`zero:run:${run.id}`, JSON.stringify(run), { ex: 60 * 60 * 24 * 90 });
}
export async function getRuns(): Promise<RunRecord[]> {
  const values = await redis().lrange<string>('zero:runs', 0, 19);
  return values.map((value) => typeof value === 'string' ? JSON.parse(value) as RunRecord : value as unknown as RunRecord);
}
export async function getDailySpend(): Promise<number> {
  const key = `zero:spend:${new Date().toISOString().slice(0, 10)}`;
  return Number((await redis().get<number>(key)) ?? 0);
}
export async function addDailySpend(amount: number) {
  const key = `zero:spend:${new Date().toISOString().slice(0, 10)}`;
  const db = redis();
  await db.incrbyfloat(key, amount);
  await db.expire(key, 60 * 60 * 48);
}
