import { generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import { config } from './config';
import { addDailySpend, getDailySpend, type Idea } from './store';
const openai = createOpenAI({ apiKey: process.env.AI_GATEWAY_API_KEY, baseURL: 'https://ai-gateway.vercel.sh/v1' });
const searchTopics = [
  'small business repetitive administrative tasks underserved software automation 2026',
  'micro SaaS customer complaints workflow gaps freelancers small companies',
  'digital products recurring niche demand underserved professional communities',
  'AI automation services businesses willing to pay monthly subscription',
  'public datasets monitoring alerts paid niche information services demand',
  'cross-border digital services low competition English language market gaps',
];
async function searchWeb(query: string) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, search_depth: 'advanced', max_results: 5, include_answer: false }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error(`Research provider returned ${response.status}`);
  const data = await response.json() as { results?: { title?: string; url?: string; content?: string }[] };
  return (data.results ?? []).map((r) => ({ title: r.title ?? 'Untitled source', url: r.url ?? '', snippet: (r.content ?? '').slice(0, 700) }));
}
const resultSchema = z.object({ ideas: z.array(z.object({
  name: z.string(), customer: z.string(), problem: z.string(), solution: z.string(), monetization: z.string(),
  demandScore: z.number().min(0).max(10), competitionScore: z.number().min(0).max(10),
  feasibilityScore: z.number().min(0).max(10), marginScore: z.number().min(0).max(10),
  risk: z.string(), validationPlan: z.string(), evidenceIndexes: z.array(z.number().int().min(0)),
})).max(12) });
export async function runResearch() {
  const before = await getDailySpend(), reservation = 0.10;
  if (config.dailySpendLimitUsd - before < reservation) throw new Error('Daily AI budget reached. Research paused safely.');
  await addDailySpend(reservation);
  const topics = searchTopics.slice(0, Math.min(searchTopics.length, config.maxIdeasPerRun));
  const batches = await Promise.all(topics.map(async (query) => ({ query, results: await searchWeb(query) })));
  const evidence = batches.flatMap((b) => b.results.map((r) => ({ ...r, query: b.query })));
  const { object } = await generateObject({
    model: openai(config.model), schema: resultSchema,
    system: `You are a skeptical venture research analyst. Find commercially viable, low-capital digital businesses that can be operated mostly by software and AI, without relying on the founder's personal trade skills, contacts, or audience. Search globally; do not assume Hungary. Do not invent demand. Separate evidence from assumptions. Prefer clear paying customer, urgent recurring problem, measurable ROI, simple delivery, legal data sources, low support burden and recurring revenue. Avoid spam, deceptive claims, regulated financial/medical/legal advice, copyright infringement, scraping behind logins, and businesses requiring large upfront capital. CompetitionScore means attractiveness: 10 = low competition. Rank ideas for a realistic path to net 5,000 HUF/day, but never claim guaranteed revenue. Cite only supplied evidence indexes. Give a cheap validation plan before building. Return at most ${config.maxIdeasPerRun} distinct ideas.`,
    prompt: `Today's date: ${new Date().toISOString()}. Research findings:\n${JSON.stringify(evidence).slice(0, 48_000)}\nEvaluate and rank opportunities.`,
    maxOutputTokens: 3500,
  });
  const ideas: Idea[] = object.ideas.map((idea) => {
    const totalScore = Math.round((idea.demandScore * 0.32 + idea.competitionScore * 0.22 + idea.feasibilityScore * 0.26 + idea.marginScore * 0.20) * 10);
    return { ...idea, totalScore, evidence: idea.evidenceIndexes.filter((i) => evidence[i]).slice(0, 4).map((i) => evidence[i]) };
  }).sort((a, b) => b.totalScore - a.totalScore);
  return { ideas, searches: batches.length, estimatedCostUsd: reservation, evidenceCount: evidence.length };
}
