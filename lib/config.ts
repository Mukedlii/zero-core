const configuredSpendLimit = Number(process.env.DAILY_SPEND_LIMIT_USD ?? 2);
const configuredMaxIdeas = Number(process.env.MAX_IDEAS_PER_RUN ?? 8);
const configuredProductSpendLimit = Number(process.env.PRODUCT_DAILY_LIMIT_USD ?? 1);

export const config = {
  dailySpendLimitUsd: Number.isFinite(configuredSpendLimit) ? Math.max(0.25, configuredSpendLimit) : 2,
  maxIdeasPerRun: Number.isFinite(configuredMaxIdeas) ? Math.min(12, Math.max(1, configuredMaxIdeas)) : 8,
  productDailySpendLimitUsd: Number.isFinite(configuredProductSpendLimit) ? Math.min(Number.isFinite(configuredSpendLimit) ? Math.max(0.25, configuredSpendLimit) : 2, Math.max(0, configuredProductSpendLimit)) : 1,
};
export function missingEnv() {
  const required = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'CRON_SECRET', 'ADMIN_PASSWORD'];
  const missing = required.filter((key) => !process.env[key]);
  const hasSearchProvider = ['TAVILY_API_KEY', 'BRAVE_SEARCH_API_KEY', 'SERPER_API_KEY', 'EXA_API_KEY'].some((key) => !!process.env[key]);
  if (!hasSearchProvider) missing.push('At least one search key: TAVILY_API_KEY / BRAVE_SEARCH_API_KEY / SERPER_API_KEY / EXA_API_KEY');
  return missing;
}

/** Commercial checkout is disabled until the seller's mandatory public information and policies are configured. */
export function missingCommerceEnv() {
  const required = ['SELLER_LEGAL_NAME', 'SELLER_ADDRESS', 'SELLER_EMAIL', 'PRIVACY_POLICY_URL', 'TERMS_URL', 'REFUND_POLICY_URL'];
  const missing = required.filter((key) => !process.env[key]?.trim());
  for (const key of ['PRIVACY_POLICY_URL', 'TERMS_URL', 'REFUND_POLICY_URL']) {
    const value = process.env[key];
    if (value) {
      try { if (new URL(value).protocol !== 'https:') missing.push(key + ' (must be HTTPS)'); }
      catch { missing.push(key + ' (invalid URL)'); }
    }
  }
  return missing;
}
