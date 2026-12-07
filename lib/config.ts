export const config = {
  dailySpendLimitUsd: Math.max(0.25, Number(process.env.DAILY_SPEND_LIMIT_USD ?? 2)),
  maxIdeasPerRun: Math.min(12, Math.max(1, Number(process.env.MAX_IDEAS_PER_RUN ?? 8))),
  model: process.env.AI_MODEL || 'openai/gpt-4.1-mini',
};
export function missingEnv() {
  const required = ['AI_GATEWAY_API_KEY', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'CRON_SECRET', 'ADMIN_PASSWORD'];
  const missing = required.filter((key) => !process.env[key]);
  const hasSearchProvider = ['TAVILY_API_KEY', 'BRAVE_SEARCH_API_KEY', 'SERPER_API_KEY', 'EXA_API_KEY'].some((key) => !!process.env[key]);
  if (!hasSearchProvider) missing.push('At least one search key: TAVILY_API_KEY / BRAVE_SEARCH_API_KEY / SERPER_API_KEY / EXA_API_KEY');
  return missing;
}
