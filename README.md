# ZERO CORE — Autonomous Venture Lab

ZERO CORE is being developed as a guarded autonomous digital-business operator. It is designed to discover opportunities, validate demand, prepare products, and operate approved business workflows with a durable audit trail.

## Implemented foundation

- Responsive command-center dashboard and API-key-free demo.
- Evidence-based global market research using Tavily.
- Structured opportunity scoring through Vercel AI Gateway.
- Upstash-backed run history, spend counters, deduplication and opportunity pipeline.
- Hourly autonomous-cycle entry point (/api/agent) with overlap lock.
- Telegram summaries and failure notifications.
- Daily AI spend cap and bounded research output.
- Approval-required pipeline records and explicit guardrails.

## Current autonomy boundary

The current cycle researches and qualifies opportunities and places promising candidates into a persistent pipeline. It does not yet independently build and publish a production product, contact customers, spend on advertising, accept payments, or make legal/tax decisions. Those capabilities require additional implementation and provider credentials. External side effects must remain approval-gated until tested and explicitly enabled.

A scheduled invocation is not the same as guaranteed 24/7 execution. Vercel plan limits, cron delivery, provider availability, and configured secrets affect actual operation. The hourly cron schedule requires a Vercel plan that supports hourly cron jobs.

## Required environment variables

- AI_GATEWAY_API_KEY
- TAVILY_API_KEY
- UPSTASH_REDIS_REST_URL
- UPSTASH_REDIS_REST_TOKEN
- CRON_SECRET
- ADMIN_PASSWORD

Optional: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, AI_MODEL, DAILY_SPEND_LIMIT_USD, MAX_IDEAS_PER_RUN.

## API

- GET /api/health — readiness and missing variable names.
- POST /api/demo — deterministic no-cost preview; no API, database or Telegram calls.
- GET /api/agent — cron-triggered autonomous research/qualification cycle; requires Authorization: Bearer CRON_SECRET or operator session.
- POST /api/agent — manually trigger one autonomous cycle.
- POST /api/run — manual research-only run.
- GET /api/dashboard — protected history and spend totals.
- GET|POST|DELETE /api/session — operator session management.

## Deployment

Import the repository into Vercel and configure the required environment variables. The cron is configured hourly. Confirm the Vercel plan supports this cadence before relying on it; if it does not, use an external scheduler or upgrade the plan. Cron requests are authenticated with CRON_SECRET.

## Development

Run npm install, then npm run build.
