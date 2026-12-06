# ZERO CORE — Autonomous Venture Lab

A safety-first MVP for discovering and ranking digital business opportunities. The system gathers public web evidence with Tavily, evaluates opportunities with a model through Vercel AI Gateway, stores runs and daily spend reservations in Upstash Redis, and can send Telegram reports. Tavily/search-provider charges are billed separately by that provider.

## What is implemented

- Dark, responsive venture command-center dashboard.
- Evidence-first market research across multiple global opportunity themes.
- Structured AI scoring: demand, competition attractiveness, feasibility, margin potential.
- Source links attached to each scored idea.
- Daily AI spend cap with a fixed pre-run budget reservation and bounded output size.
- Authenticated execution endpoint for cron/manual triggering.
- Persistent run history and spend counters in Upstash Redis.
- Optional Telegram summary and failure notifications.
- Health endpoint that reports missing configuration without exposing secret values.

## Important product boundary

This is the first executable research-and-ranking core, not a fully autonomous revenue-generating company yet. It does not create accounts, publish products, spend money on ads, accept payments, send cold outreach, or make legal/tax decisions. Those actions need separate integrations, tests, and explicit approval gates. A profit target is not a revenue guarantee.

## Setup

1. Import this repository into Vercel.
2. Add environment variables from `.env.example` in Vercel Project Settings.
3. Set `CRON_SECRET` to a long random value and `ADMIN_PASSWORD` to a separate strong operator password. Do not expose either in browser code.
4. Deploy. `GET /api/health` should return `status: ready` once required services are configured.
5. The included `vercel.json` runs daily at 07:00 UTC. Change the schedule after confirming the preferred local time and Vercel plan limits.

## Required environment variables

`AI_GATEWAY_API_KEY`, `TAVILY_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`, `ADMIN_PASSWORD`.

Optional: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `AI_MODEL`, `DAILY_SPEND_LIMIT_USD`, `MAX_IDEAS_PER_RUN`.

## API

- `GET /api/health` — public readiness status and missing variable names.
- `GET /api/run` — protected research run (Vercel Cron).
- `POST /api/run` — protected manual research run.
- `GET /api/dashboard` — protected run history and spend totals.
- `GET /api/session` — checks the current operator session.
- `POST /api/session` — exchanges the operator password for a 12-hour HttpOnly session cookie, with failed-login throttling.
- `DELETE /api/session` — clears the operator session.

## Development

```bash
cp .env.example .env.local
npm install
npm run dev
```
