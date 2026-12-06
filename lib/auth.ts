import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
const COOKIE = 'zero_session';
const MAX_AGE_SECONDS = 60 * 60 * 12;
function signature(value: string) {
  return createHmac('sha256', process.env.CRON_SECRET ?? '').update(value).digest('hex');
}
export function createSession() {
  const issued = Math.floor(Date.now() / 1000).toString();
  return `${issued}.${signature(issued)}`;
}
export function validSession(request: NextRequest) {
  const raw = request.cookies.get(COOKIE)?.value;
  if (!raw || !process.env.CRON_SECRET) return false;
  const [issued, supplied, extra] = raw.split('.');
  if (!issued || !supplied || extra) return false;
  const age = Math.floor(Date.now() / 1000) - Number(issued);
  if (!Number.isFinite(age) || age < 0 || age > MAX_AGE_SECONDS) return false;
  const expected = signature(issued);
  const a = Buffer.from(supplied, 'hex'), b = Buffer.from(expected, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
export function isAuthorized(request: NextRequest) {
  const cron = process.env.CRON_SECRET;
  return (!!cron && request.headers.get('authorization') === `Bearer ${cron}`) || validSession(request);
}
export const sessionCookie = COOKIE;
