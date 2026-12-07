# ZERO CORE — Autonomous Venture Lab

ZERO CORE is a guarded autonomous digital-business research and venture workflow. It discovers opportunities globally, cross-checks market signals, ranks evidence-backed ideas, and maintains a persistent pipeline for validation and product preparation.

## Implemented foundation

- Responsive command-center dashboard and API-key-free simulated demo.
- Multi-provider market research with Tavily, Brave Search, Google results via Serper, and Exa (configure one or more).
- Public community signals from Hacker News and Stack Exchange; optional GitHub repository signals.
- URL deduplication, source attribution, provider health, evidence indexes, source-corroboration scoring, and recency weighting. Separate communities within one provider are not miscounted as independent sources.
- Structured opportunity scoring through Vercel AI Gateway.
- Upstash-backed run history, spend counters, deduplication and opportunity pipeline.
- Hourly autonomous-cycle entry point (/api/agent) with overlap lock.
- Telegram summaries and failure notifications.
- Daily AI spend cap and bounded research output.
- Approval-required pipeline records and explicit guardrails.

## Research source strategy

At least one paid web-search provider key is required. For better geographic and index diversity, configure two or more:
- Tavily: broad web discovery and extracted page snippets.
- Brave Search: independent web index.
- Serper: Google search results through Serper.
- Exa: semantic search and page content.
- Hacker News and Stack Exchange are queried as public community-signal sources without a key; Stack Exchange covers Stack Overflow, Web Applications, Freelancing and Workplace. Availability and rate limits are not guaranteed.
- GitHub repository search is optional and requires GITHUB_RESEARCH_TOKEN.

Community activity is only a qualitative signal. Votes, comments, stars, and search-result counts are not proof of purchasing intent. ZERO CORE reduces the score when an idea is supported by only one independent source. It does not claim that every provider was successful; source health and result counts are stored with each run.

## Current autonomy boundary

The current cycle researches and qualifies opportunities and places promising candidates into a persistent pipeline. It does not yet independently build and publish a production product, contact customers, spend on advertising, accept payments, or make legal/tax decisions. Those capabilities require additional implementation and provider credentials. External side effects must remain approval-gated until tested and explicitly enabled.

A scheduled invocation is not the same as guaranteed 24/7 execution. Vercel plan limits, cron delivery, provider availability, and configured secrets affect actual operation. The hourly cron schedule requires a Vercel plan that supports hourly cron jobs.

## Required environment variables

- AI_GATEWAY_API_KEY
- UPSTASH_REDIS_REST_URL
- UPSTASH_REDIS_REST_TOKEN
- CRON_SECRET
- ADMIN_PASSWORD
- At least one of TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, SERPER_API_KEY, EXA_API_KEY

Optional: GITHUB_RESEARCH_TOKEN, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, AI_MODEL, DAILY_SPEND_LIMIT_USD, MAX_IDEAS_PER_RUN.

## API

- GET /api/health — readiness and missing variable names.
- POST /api/demo — deterministic no-cost preview; no API, database or Telegram calls.
- GET /api/agent — cron-triggered autonomous research/qualification cycle; requires Authorization: Bearer CRON_SECRET or operator session.
- POST /api/agent — manually trigger one autonomous cycle.
- POST /api/run — manual research-only run.
- GET /api/dashboard — protected history, pipeline and spend totals.
- GET|POST|DELETE /api/session — operator session management.

## Deployment

Import the repository into Vercel and configure the required environment variables. The cron is configured hourly. Confirm the Vercel plan supports this cadence before relying on it; if it does not, use an external scheduler or upgrade the plan. Cron requests are authenticated with CRON_SECRET.

## Development

Run npm install, then npm run build.
