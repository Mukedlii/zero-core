import { redis } from './store';
import { config } from './config';

/**
 * Atomically reserves estimated model spend before a generation request.
 * This is a conservative internal budget guard, not a provider billing guarantee.
 */
export async function reserveProductBudget(amountUsd = 0.15): Promise<{ release: () => Promise<void> } | null> {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return null;
  const limit = Math.min(config.dailySpendLimitUsd, Number(process.env.PRODUCT_DAILY_LIMIT_USD ?? 1));
  if (!Number.isFinite(limit) || limit <= 0) return null;
  const key = 'zero:product-spend:' + new Date().toISOString().slice(0, 10);
  const db = redis();
  let reserved = false;
  try {
    const total = Number(await db.incrbyfloat(key, amountUsd));
    if (!Number.isFinite(total) || total > limit + 1e-9) {
      await db.incrbyfloat(key, -amountUsd);
      return null;
    }
    try {
      await db.expire(key, 172800);
    } catch {
      await db.incrbyfloat(key, -amountUsd);
      return null;
    }
    reserved = true;
  } catch {
    // Fail closed: never start paid generation if the budget counter is unavailable.
    return null;
  }
  return {
    release: async () => {
      if (!reserved) return;
      reserved = false;
      await db.incrbyfloat(key, -amountUsd);
    },
  };
}
