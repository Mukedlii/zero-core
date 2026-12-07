# ZERO CORE — Autonomous Digital Venture System

ZERO CORE is a guarded venture workflow that researches global demand, qualifies opportunities, generates digital-product drafts, creates public product pages, accepts Revolut bank transfers and cryptocurrency payments, and delivers paid digital products by email through Resend.

## Implemented

- Evidence-based market research through Tavily, Brave, Serper, Exa, Hacker News and Stack Exchange.
- AI scoring and product generation through either direct `OPENAI_API_KEY` or `AI_GATEWAY_API_KEY`; otherwise zero-cost heuristic scoring, recency weighting, source attribution and persistent opportunity pipeline.
- Operator dashboard with protected session and Redis-backed history.
- Autonomous venture cycle: selects one qualified opportunity, generates a substantial AI-assisted implementation pack when AI Gateway is available, otherwise creates a zero-cost structured fallback, then creates a product page and buyer-validation page.
- First-party publishing: each autonomous cycle publishes the selected product to `/marketplace`, creates three practical SEO resource pages under `/resources/<product>/<slug>`, links them from the product page, and includes them in the runtime sitemap/robots rules. These are published on the owned Vercel site; search indexing and traffic are not guaranteed.
- Consent-only buyer follow-up: after a visitor explicitly opts in on the validation form, Resend sends one product-preview email per email address and experiment. No cold email or bulk outreach is sent.
- Optional social launch publishing: when owner-controlled Bluesky or Mastodon credentials are configured, a single transparent product-preview announcement is published per product, with duplicate protection. No credentials means no external post.
- Public product page at `/p/[productId]`.
- Revolut bank-transfer checkout in USD/EUR with unique payment references and operator-confirmed incoming transfers.
- NOWPayments crypto invoices with signed IPN verification (merchant-supported coins only).
- Protected operator action to confirm a received Revolut transfer and trigger Resend email delivery.
- Idempotency keys, checkout rate limiting and explicit delivery status.
- Telegram operational notifications and scheduled research cycle.
- Product drafts are private to the operator until the operator shares the public product URL.

## Important boundaries

This is a revenue-capable technical foundation, not a promise of sales or profit. It does not guarantee customers, conversion, or a 5,000 HUF/day net result. AI-generated product content and price recommendations must be reviewed before sale. AI-assisted product generation uses the configured model provider; research can run without AI Gateway using a clearly labelled heuristic scoring mode. AI product generation reserves an estimated amount against a daily internal budget; this is not an exact provider invoice or a hard limit on provider billing. If AI Gateway is unavailable or its budget is exhausted, a zero-cost structured template is generated instead. Monitor actual provider usage in the provider dashboard.

The system does not send unsolicited messages, buy ads, or make legal/tax decisions. It can publish a single public launch notice to the operator's own Bluesky and/or Mastodon accounts only when those account credentials are explicitly configured. It does not post to third-party communities or contact community members. It sends a single follow-up only to a person who explicitly consents on the validation form. Public channel research produces links, not verified buyer leads. The operator must distribute the validation page to attract the first visitors and review legal/tax requirements before commercial operation. The operator is responsible for business registration, consumer terms, privacy notices, VAT/tax handling, refund policy and any required invoicing. Revolut and Resend accounts must be owned and verified by the operator.

The payment integrations support manual Revolut bank transfers in USD/EUR and crypto invoices in USD/EUR through NOWPayments. The customer selects from the merchant's enabled crypto assets; availability depends on the merchant account and network. Revolut bank transfers are not automatically reconciled: an operator must verify the incoming transaction in Revolut before pressing the protected confirmation button. Do not confirm based on a screenshot or buyer claim. Automatic tax calculation, subscriptions, refunds and accounting integration are not implemented.

## Required environment variables

- `OPENAI_API_KEY` — optional direct OpenAI API key.
- `AI_GATEWAY_API_KEY` — optional Vercel AI Gateway key; when both are set, Gateway is preferred. Without either, research uses zero-cost heuristic scoring and products remain drafts.
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `CRON_SECRET`
- `ADMIN_PASSWORD`
- At least one of `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `SERPER_API_KEY`, `EXA_API_KEY`

## Commerce environment variables

- `APP_URL` — canonical deployed site URL, without a trailing slash.
- `REVOLUT_ACCOUNT_NAME` — account holder name shown to buyers.
- `REVOLUT_IBAN` — receiving IBAN shown to buyers.
- Optional `REVOLUT_BIC` and `REVOLUT_BANK_NAME`.
- `NOWPAYMENTS_API_KEY` — NOWPayments merchant API key.
- `NOWPAYMENTS_IPN_SECRET` — NOWPayments IPN signing secret.
- `RESEND_API_KEY` — Resend API key.
- `EMAIL_FROM` — sender address verified in Resend.
- `SELLER_LEGAL_NAME` — legal name of the seller.
- `SELLER_ADDRESS` — seller's official postal address.
- `SELLER_EMAIL` — public customer contact email.
- `PRIVACY_POLICY_URL`, `TERMS_URL`, `REFUND_POLICY_URL` — public HTTPS links to the final, operator-reviewed documents. `/legal` lists any missing requirements.
- Every checkout requires separate acceptance of the terms/privacy/refund links and explicit consent to immediate digital delivery; consent timestamps and accepted URLs are stored with the order.
- Optional `BLUESKY_HANDLE` and `BLUESKY_APP_PASSWORD` — use a Bluesky app password, never the main account password.
- Optional `BLUESKY_PDS_URL` — defaults to `https://bsky.social`.
- Optional `MASTODON_INSTANCE_URL` and `MASTODON_ACCESS_TOKEN` — token must have `write:statuses` scope.
- Optional `PRODUCT_DAILY_LIMIT_USD` — internal estimated generation reservation cap, defaults to 1 USD/day.

## Payment setup

1. Set the Revolut account holder name and receiving IBAN in Vercel environment variables.
2. Configure NOWPayments API and IPN secrets and set the IPN URL to `https://YOUR_DOMAIN/api/nowpayments-webhook`.
3. Configure a verified sender domain in Resend and set `EMAIL_FROM`.
4. Test with a low-value transfer and crypto payment before offering products publicly.
5. Confirm Revolut transfers only after the funds are visible in the account transaction history.

## API

- `GET /api/health` — environment, Redis and commerce readiness.
- `POST /api/demo` — no-cost illustrative preview.
- `GET|POST /api/session` — operator session.
- `POST /api/run` — manual research run.
- `GET|POST /api/agent` — protected autonomous research/qualification cycle.
- `GET /api/dashboard` — protected run history and pipeline.
- `GET|POST /api/product` — list products or generate a product draft from a qualified opportunity; protected.
- `POST /api/checkout` — create a Revolut transfer order and return account details plus a unique payment reference.
- `POST /api/orders/[id]/confirm` — protected manual confirmation of a received bank transfer and digital delivery.
- `POST /api/crypto-checkout` — create a NOWPayments invoice.
- `POST /api/nowpayments-webhook` — verify signed NOWPayments IPN and deliver paid products.
- `GET /api/orders` — protected recent-order ledger.

## Scheduling

The configured cron invokes the full bounded venture cycle once daily at 07:00 UTC (08:00 Hungary winter time / 09:00 summer time), which is compatible with Vercel Hobby. The cycle researches, scores, generates one product draft, creates its validation page, and emails an operational report to Telegram. Vercel Pro supports more frequent schedules (including hourly); change `vercel.json` only if the connected team plan supports that cadence. Manual runs remain available from the dashboard. Cron delivery and provider quotas affect actual scheduling; this is not uninterrupted 24/7 execution.

## Development

Run `npm install`, then `npm run lint` and `npm run build`.
