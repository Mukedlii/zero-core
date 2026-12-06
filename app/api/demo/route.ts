import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public, deterministic preview: no provider calls, secrets, storage writes or spending.
export async function POST() {
  const startedAt = new Date().toISOString();
  const ideas = [
    {
      name: 'TenderPulse — niche tender alerts',
      customer: 'Small specialist suppliers and subcontractors',
      problem: 'Relevant public tenders are scattered across portals and are easy to miss.',
      solution: 'A focused alert service that filters public tender notices by niche, region and eligibility, then sends concise daily digests.',
      monetization: '€19–€49/month subscription',
      demandScore: 8, competitionScore: 7, feasibilityScore: 8, marginScore: 8,
      risk: 'Public procurement data access and alert accuracy must be validated; established portals already exist.',
      validationPlan: 'Interview 10 suppliers in one narrow category, manually curate 20 relevant notices, and test whether at least 3 will pay for a pilot.',
      evidence: [], totalScore: 78
    },
    {
      name: 'ReviewSignal — review change monitor',
      customer: 'Independent multi-location service businesses',
      problem: 'Owners notice damaging review trends late and struggle to spot recurring complaints.',
      solution: 'A compliant monitoring and weekly summary product using approved review-platform APIs or customer-provided exports.',
      monetization: '€15–€39/month per location',
      demandScore: 7, competitionScore: 6, feasibilityScore: 8, marginScore: 8,
      risk: 'Platform API terms, access limits and incumbents; avoid unauthorized scraping.',
      validationPlan: 'Build a sample report from customer-supplied data and secure 3 paid design partners before automating.',
      evidence: [], totalScore: 72
    },
    {
      name: 'PolicyDiff — website policy change alerts',
      customer: 'Small e-commerce operators and digital agencies',
      problem: 'Changes to supplier, marketplace or platform policies can create operational surprises.',
      solution: 'Track selected public policy pages and summarize material text changes with links to the original pages.',
      monetization: '€9–€29/month by monitored workspace',
      demandScore: 7, competitionScore: 7, feasibilityScore: 9, marginScore: 7,
      risk: 'False positives, page access restrictions and willingness to pay need testing.',
      validationPlan: 'Choose one narrow platform ecosystem, publish 5 sample change reports and measure sign-ups from relevant communities.',
      evidence: [], totalScore: 75
    },
    {
      name: 'QuoteKit — micro-business quote follow-up assistant',
      customer: 'Small service firms that send frequent estimates',
      problem: 'Quotes go unanswered because follow-up is inconsistent and time-consuming.',
      solution: 'A lightweight quote tracker with reminders and editable follow-up templates, with messages sent only after user approval.',
      monetization: '€12–€29/month',
      demandScore: 8, competitionScore: 5, feasibilityScore: 8, marginScore: 8,
      risk: 'Crowded CRM market; needs a sharply defined niche and privacy-safe handling.',
      validationPlan: 'Test with one trade niche using a no-code prototype and compare follow-up rates over two weeks.',
      evidence: [], totalScore: 73
    }
  ];
  return NextResponse.json({
    ok: true,
    demo: true,
    run: {
      id: 'demo-' + randomUUID(),
      startedAt,
      finishedAt: new Date().toISOString(),
      status: 'completed',
      searches: 6,
      estimatedCostUsd: 0,
      ideas,
      demo: true,
      note: 'Simulated demonstration data. No live search, AI provider, database or Telegram was used.'
    }
  });
}
