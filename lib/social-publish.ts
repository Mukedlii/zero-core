import { randomUUID } from 'node:crypto';
import { redis } from './store';
import type { ProductDraft } from './products';

type PublishedPost = { platform: string; url: string; publishedAt: string };
type PublishResult = { platform: string; status: 'published' | 'skipped' | 'failed'; url?: string; reason?: string };

function postText(product: ProductDraft, url: string) {
  const title = Array.from(product.title).slice(0, 90).join('');
  const prefix = 'New practical toolkit: ' + title + '. Early-stage resource for ' +
    Array.from(product.targetBuyer).slice(0, 85).join('') +
    '. No customer results or savings are claimed.';
  const suffix = ' Preview: ' + url;
  const available = Math.max(0, 295 - Array.from(suffix).length);
  return Array.from(prefix).slice(0, available).join('') + suffix;
}

async function publishBluesky(product: ProductDraft, url: string): Promise<PublishResult> {
  const handle = process.env.BLUESKY_HANDLE;
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!handle || !password) return { platform: 'bluesky', status: 'skipped', reason: 'credentials_not_configured' };
  const serviceUrl = new URL(process.env.BLUESKY_PDS_URL || 'https://bsky.social');
  if (serviceUrl.protocol !== 'https:') throw new Error('Bluesky PDS URL must use HTTPS');
  const service = serviceUrl.toString().replace(/\/$/, '');
  const login = await fetch(service + '/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: handle, password }), cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const session = await login.json().catch(() => ({})) as { did?: string; accessJwt?: string };
  if (!login.ok || !session.did || !session.accessJwt) throw new Error('Bluesky authentication failed (' + login.status + ')');
  const text = postText(product, url);
  const start = text.indexOf(url);
  const record: Record<string, unknown> = {
    $type: 'app.bsky.feed.post', text, createdAt: new Date().toISOString(),
    facets: [{ index: { byteStart: new TextEncoder().encode(text.slice(0, start)).length, byteEnd: new TextEncoder().encode(text.slice(0, start + url.length)).length },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }] }],
  };
  const response = await fetch(service + '/xrpc/com.atproto.repo.createRecord', {
    method: 'POST', headers: { authorization: 'Bearer ' + session.accessJwt, 'content-type': 'application/json' },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record }), cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({})) as { uri?: string };
  if (!response.ok || !data.uri) throw new Error('Bluesky publish failed (' + response.status + ')');
  const rkey = data.uri.split('/').pop() || '';
  return { platform: 'bluesky', status: 'published', url: 'https://bsky.app/profile/' + encodeURIComponent(handle) + '/post/' + encodeURIComponent(rkey) };
}

async function publishMastodon(product: ProductDraft, url: string): Promise<PublishResult> {
  const instance = process.env.MASTODON_INSTANCE_URL;
  const token = process.env.MASTODON_ACCESS_TOKEN;
  if (!instance || !token) return { platform: 'mastodon', status: 'skipped', reason: 'credentials_not_configured' };
  const base = new URL(instance);
  if (base.protocol !== 'https:') throw new Error('Mastodon instance URL must use HTTPS');
  const text = postText(product, url);
  const response = await fetch(new URL('/api/v1/statuses', base), {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': 'zero-core-' + product.id },
    body: new URLSearchParams({ status: text, visibility: 'public', language: 'en' }),
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({})) as { url?: string };
  if (!response.ok || !data.url) throw new Error('Mastodon publish failed (' + response.status + ')');
  return { platform: 'mastodon', status: 'published', url: data.url };
}

/** Publishes one transparent launch notice to explicitly configured owner accounts only. */
export async function publishSocialLaunch(product: ProductDraft, validationUrl: string): Promise<PublishResult[]> {
  if (product.status !== 'live') return [];
  const db = redis();
  const results: PublishResult[] = [];
  for (const [platform, publish] of [['bluesky', publishBluesky], ['mastodon', publishMastodon]] as const) {
    const key = 'zero:social:published:' + platform + ':' + product.id;
    const existing = await db.get<PublishedPost>(key);
    if (existing?.url) {
      results.push({ platform, status: 'published', url: existing.url });
      continue;
    }
    const lockKey = key + ':lock';
    const lockToken = randomUUID();
    const lock = await db.set(lockKey, lockToken, { nx: true, ex: 120 });
    if (lock !== 'OK') {
      results.push({ platform, status: 'skipped', reason: 'publication_already_running' });
      continue;
    }
    try {
      const result = await publish(product, validationUrl);
      if (result.status === 'published' && result.url) {
        await db.set(key, JSON.stringify({ platform, url: result.url, publishedAt: new Date().toISOString() }), { ex: 60 * 60 * 24 * 365 });
      }
      results.push(result);
    } catch (error) {
      results.push({ platform, status: 'failed', reason: error instanceof Error ? error.message : 'unknown_error' });
    } finally {
      const currentLock = await db.get<string>(lockKey);
      if (currentLock === lockToken) await db.del(lockKey);
    }
  }
  return results;
}
