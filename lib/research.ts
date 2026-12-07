import { generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import { config } from './config';
import { collectResearch, type ResearchEvidence } from './research-sources';
import { addDailySpend, getDailySpend, type Idea } from './store';

const openai = createOpenAI({ apiKey: process.env.AI_GATEWAY_API_KEY, baseURL: 'https://ai-gateway.vercel.sh/v1' });
const searchTopics = [
  'small business repetitive administrative tasks underserved software automation customer pain',
  'micro SaaS customer complaints workflow gaps freelancers small companies willingness to pay',
  'digital products recurring niche demand underserved professional communities',
  'AI automation services businesses measurable ROI monthly subscription demand',
  'public datasets monitoring alerts paid niche information services market demand',
  'cross-border digital services low competition English language market gaps',
];

const resultSchema = z.object({ ideas: z.array(z.object({
  name: z.string(), customer: z.string(), problem: z.string(), solution: z.string(), monetization: z.string(),
  demandScore: z.number().min(0).max(10), competitionScore: z.number().min(0).max(10),
  feasibilityScore: z.number().min(0).max(10), marginScore: z.number().min(0).max(10),
  risk: z.string(), validationPlan: z.string(), evidenceIndexes: z.array(z.number().int().min(0)),
})).max(12) });

export async function runResearch() {
  const aiEnabled = Boolean(process.env.AI_GATEWAY_API_KEY);
  const reservation = aiEnabled ? 0.10 : 0;
  if (aiEnabled) {
    const before = await getDailySpend();
    if (config.dailySpendLimitUsd - before < reservation) throw new Error('Daily AI budget reached. Research paused safely.');
    await addDailySpend(reservation);
  }

  const topics = searchTopics.slice(0, Math.min(searchTopics.length, config.maxIdeasPerRun));
  const batches = await Promise.all(topics.map(async (query) => ({ query, ...(await collectResearch(query)) })));
  const evidence: ResearchEvidence[] = [];
  const seen = new Set<string>();
  for (const batch of batches) for (const item of batch.evidence) {
    const key = item.url.toLowerCase().replace(/\/$/, '').split('?')[0];
    if (!seen.has(key)) { seen.add(key); evidence.push(item); }
  }
  const sources = ['Tavily', 'Brave Search', 'Serper', 'Exa', 'Hacker News', 'Stack Exchange', 'GitHub'].map((source) => {
    const statuses = batches.flatMap((batch) => batch.sources).filter((item) => item.source === source && item.enabled);
    return {
      source,
      enabled: source === 'Hacker News' || source === 'Reddit' || !!({
        Tavily: process.env.TAVILY_API_KEY, 'Brave Search': process.env.BRAVE_SEARCH_API_KEY,
        Serper: process.env.SERPER_API_KEY, Exa: process.env.EXA_API_KEY, GitHub: process.env.GITHUB_RESEARCH_TOKEN,
      } as Record<string, string | undefined>)[source],
      ok: statuses.length > 0 && statuses.some((item) => item.ok),
      results: statuses.reduce((sum, item) => sum + item.results, 0),
      errors: statuses.map((item) => item.error).filter((error): error is string => !!error).slice(0, 2),
    };
  });

  if (evidence.length < 3) throw new Error('Too little independent evidence returned. Check search provider availability; no opportunity will be qualified from a weak sample.');
  const object = aiEnabled
    ? (await generateObject({
        model: openai(config.model), schema: resultSchema,
        system: `You are a skeptical global venture research analyst. Find commercially viable, low-capital digital businesses that can be operated mostly by software and AI. Search globally; do not assume Hungary. Do not invent demand. Separate evidence from assumptions. Prefer clear paying customer, urgent recurring problem, measurable ROI, simple delivery, legal data sources, low support burden and recurring revenue. CompetitionScore means attractiveness: 10 = low competition. Rank ideas for a realistic path to net 5,000 HUF/day, but never claim guaranteed revenue. Avoid spam, deceptive claims, regulated financial/medical/legal advice, copyright infringement, scraping behind logins, and businesses requiring large upfront capital. Community posts and support questions are demand signals, not proof of willingness to pay. Prefer corroboration across independent sources and recent evidence. Cite only supplied evidence indexes. Give a cheap validation plan before building. Return at most ${config.maxIdeasPerRun} distinct ideas.`,
        prompt: `Today's date: ${new Date().toISOString()}.
Available research sources:
${JSON.stringify(sources)}
Research evidence (each item includes its source and query):
${JSON.stringify(evidence).slice(0, 62_000)}
Evaluate and rank opportunities. Never treat missing sources as positive evidence.`,
        maxOutputTokens: 4000,
      })).object
    : {
        ideas: topics.map((query) => {
          const related = evidence.map((item, index) => ({ item, index }))
            .filter(({ item }) => item.query === query);
          const items = related.length ? related : evidence.map((item, index) => ({ item, index }));
          const indexes = items.slice(0, 5).map(({ index }) => index);
          const uniqueSources = new Set(items.map(({ item }) => item.source?.split(' (')[0] ?? 'unknown')).size;
          const signalCount = items.length;
          const demandScore = Math.min(8, 3 + signalCount);
          const competitionScore = Math.min(7, 3 + uniqueSources);
          const feasibilityScore = 6;
          const marginScore = 7;
          const label = query.includes('administrative') ? 'Small-business admin workflow automation'
            : query.includes('micro SaaS') ? 'Niche micro-SaaS workflow tool'
            : query.includes('digital products') ? 'Specialist digital workflow toolkit'
            : query.includes('AI automation') ? 'Measurable business-process automation service'
            : query.includes('public datasets') ? 'Niche public-data monitoring service'
            : 'Cross-border specialist digital service';
          return {
            name: label,
            customer: 'Small businesses and independent professionals in the researched niche',
            problem: 'The collected public signals suggest recurring workflow friction; willingness to pay is not yet validated.',
            solution: 'Validate one narrow workflow with prospective buyers, then build a small template, alert or automation prototype.',
            monetization: 'Test a one-time setup fee or a modest monthly subscription after customer interviews.',
            demandScore, competitionScore, feasibilityScore, marginScore,
            risk: 'Heuristic, non-AI assessment. Search results are demand signals only and do not prove purchase intent.',
            validationPlan: 'Interview 5 target buyers, confirm the problem occurs weekly, request a paid pilot commitment, and only then build.',
            evidenceIndexes: indexes,
          };
        }),
      };
  const ideas: Idea[] = object.ideas.map((idea) => {
    const indexes = [...new Set(idea.evidenceIndexes)].filter((i) => Number.isInteger(i) && evidence[i]);
    const evidenceItems = indexes.slice(0, 5).map((i) => evidence[i]);
    // Different Stack Exchange communities still count as one provider, not independent providers.
    const independentSources = new Set(evidenceItems.map((item) => item.source.split(' (')[0])).size;
    const freshness = evidenceItems.map((item) => {
      if (!item.publishedAt) return 0.65;
      const published = Date.parse(item.publishedAt);
      if (!Number.isFinite(published)) return 0.65;
      const ageDays = Math.max(0, (Date.now() - published) / 86_400_000);
      if (ageDays <= 90) return 1;
      if (ageDays <= 365) return 0.9;
      if (ageDays <= 730) return 0.78;
      return 0.6;
    });
    const freshnessFactor = freshness.length ? freshness.reduce((sum, value) => sum + value, 0) / freshness.length : 0.6;
    const baseScore = idea.demandScore * 0.32 + idea.competitionScore * 0.22 + idea.feasibilityScore * 0.26 + idea.marginScore * 0.20;
    const corroborationAdjustment = independentSources >= 3 ? 0.5 : independentSources === 1 ? -0.75 : 0;
    const totalScore = Math.max(0, Math.min(100, Math.round((baseScore * freshnessFactor + corroborationAdjustment) * 10)));
    return { ...idea, totalScore, evidence: evidenceItems };
  }).sort((a, b) => b.totalScore - a.totalScore);
  return {
    ideas, searches: batches.length, estimatedCostUsd: reservation, evidenceCount: evidence.length, aiMode: aiEnabled ? 'gateway' : 'heuristic',
    sources, sourcesUsed: sources.filter((source) => source.ok).map((source) => source.source),
  };
}
