import { redis } from './store';
import type { ProductDraft } from './products';

export type MarketingResource = {
  id: string;
  productId: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  createdAt: string;
};

function makeResources(product: ProductDraft): MarketingResource[] {
  const title = product.title;
  const buyer = product.targetBuyer;
  const problem = product.description;
  const now = new Date().toISOString();
  const base = [
    {
      slug: 'workflow-audit',
      title: 'A practical workflow audit for ' + buyer,
      summary: 'A repeatable way to document the task, its bottlenecks and the cost of rework before buying another tool.',
      body: [
        '## Start with the actual task',
        'Write down the event that starts the work, who owns it, which inputs are needed and what a correct result looks like. Avoid describing the task as a vague department responsibility.',
        '## Measure the current baseline',
        'Track at least five representative cases. For each one record elapsed time, active work time, hand-offs, errors, rework and delays. Keep exceptional cases separate from the normal path.',
        '## Find the repeatable friction',
        'Look for duplicate data entry, unclear ownership, missing information, repeated status checks and decisions that are made differently by different people. Do not assume automation is the answer until the cause is visible.',
        '## Define a safe pilot',
        'Choose one narrow step, preserve a manual fallback and test on real but low-risk cases. Agree in advance what counts as success and what would make you stop the pilot.',
        '## Next step',
        'The ' + title + ' toolkit is designed as a structured starting point for this review. It is an early-stage product, not a proven software system or a promise of savings.',
      ].join('\n\n'),
    },
    {
      slug: 'pilot-scorecard',
      title: 'A 7-day pilot scorecard: measure before and after',
      summary: 'A simple measurement framework to tell whether a workflow change actually helps.',
      body: [
        '## Day 1: baseline',
        'Record the existing process on three to five real examples. Measure time, errors, rework and completion rate.',
        '## Days 2–3: controlled test',
        'Apply the proposed checklist or workflow to similar cases. Keep a human reviewer and note every exception.',
        '## Day 4: inspect failures',
        'Group failures into missing inputs, unclear rules, incorrect outputs, access problems and user adoption issues.',
        '## Day 5: revise',
        'Change only the parts supported by observed failures. Do not add complexity to solve hypothetical problems.',
        '## Days 6–7: repeat and compare',
        'Run the same measurements again. Compare like with like and include the time spent operating and checking the new process.',
        '## Decision rule',
        'Continue only if quality is at least as good as the baseline and the measured benefit is worth the operating cost. Stop or redesign if errors, risk or rework increase.',
      ].join('\n\n'),
    },
    {
      slug: 'buyer-checklist',
      title: 'Questions to ask before paying for workflow automation',
      summary: 'A buyer-side checklist for evaluating a tool or implementation pack without relying on sales claims.',
      body: [
        '## Understand the problem',
        'How often does the task happen? Who feels the pain? What happens when it is delayed or done incorrectly? What does the current workaround cost?',
        '## Check the proposed solution',
        'Does it solve the exact recurring task? Can it handle exceptions? What data or permissions does it need? Can the team fall back to the existing process?',
        '## Verify the economics',
        'Compare the full cost: setup, subscription, training, review time, integrations and maintenance. Ask for a small paid pilot with clear acceptance criteria instead of a broad promise.',
        '## Protect the business',
        'Review privacy, data retention, access control, vendor terms, support and export options before sharing sensitive information.',
        '## Evaluate honestly',
        'Ask for references or a demonstration using a representative example. Treat unverified testimonials and generic savings claims as unproven.',
      ].join('\n\n'),
    },
  ];
  return base.map(item => ({
    id: product.id + ':' + item.slug,
    productId: product.id,
    slug: item.slug,
    title: item.title,
    summary: item.summary + ' Context: ' + problem,
    body: item.body,
    createdAt: now,
  }));
}

export async function publishMarketingKit(product: ProductDraft) {
  const db = redis();
  const key = 'zero:marketing:product:' + product.id;
  const existing = await db.get<MarketingResource[]>(key);
  if (existing?.length) return existing;
  const resources = makeResources(product);
  await db.set(key, JSON.stringify(resources), { ex: 60 * 60 * 24 * 365 });
  await db.lpush('zero:marketing:products', product.id);
  await db.ltrim('zero:marketing:products', 0, 99);
  return resources;
}

export async function getMarketingResources(productId: string) {
  return (await redis().get<MarketingResource[]>('zero:marketing:product:' + productId)) ?? [];
}

export async function listMarketingResources() {
  const db = redis();
  const ids = await db.lrange<string>('zero:marketing:products', 0, 99);
  const rows = await Promise.all(ids.map(id => getMarketingResources(id)));
  return rows.flat();
}
