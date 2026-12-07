import { randomUUID } from 'node:crypto';
import { collectResearch } from './research-sources';
import { redis } from './store';
import { getOpportunityPipeline } from './autonomy';
import { getProduct, saveProduct, type ProductDraft } from './products';

type Opportunity = Awaited<ReturnType<typeof getOpportunityPipeline>>[number];

function makeProduct(opportunity: Opportunity): ProductDraft {
  const title = opportunity.name.slice(0, 100);
  const steps = [
    'Map the exact recurring task and the current manual process.',
    'Record inputs, decision points, exceptions and the required output.',
    'Use the included worksheet to document the workflow from start to finish.',
    'Run the workflow on three real examples and record time, errors and blockers.',
    'Revise the checklist using observed results before operational use.',
  ];
  const description = 'A practical validation-stage toolkit for ' + opportunity.customer + '. It addresses: ' + opportunity.problem;
  const deliveryContent = '# ' + title + ' — Starter Toolkit\n\n## Target user\n' + opportunity.customer +
    '\n\n## Problem\n' + opportunity.problem + '\n\n## Proposed workflow\n' + opportunity.solution +
    '\n\n## Implementation\n' + steps.map((step, i) => (i + 1) + '. ' + step).join('\n') +
    '\n\n## Workflow worksheet\n- Trigger:\n- Inputs:\n- Current steps:\n- Decision points:\n- Exceptions:\n- Expected output:\n- Owner:\n- Completion criteria:\n' +
    '\n## Pilot measurement\nFor three real cases record baseline time, new time, error count, completion rate and user feedback. Do not claim savings until measured.' +
    '\n\n## 7-day pilot\nDay 1 baseline; days 2–3 sample cases; day 4 record failures; day 5 revise; days 6–7 repeat and compare.' +
    '\n\n## Limitations\nThis is a validation-stage toolkit, not proven software or a guarantee of results.';
  const now = new Date().toISOString();
  return {
    id: randomUUID().replace(/-/g, ''), opportunityId: opportunity.id, title, description,
    targetBuyer: opportunity.customer, priceUsd: 19, priceEur: 17,
    deliverables: ['Workflow mapping worksheet', 'Implementation checklist', 'Three-case pilot tracker', '7-day validation plan'],
    salesPageMarkdown: '# ' + title + '\n\n' + description + '\n\n## Included\n' + steps.map(s => '- ' + s).join('\n') +
      '\n\n## Honest status\nEarly validation-stage product. No customer outcomes or demand are claimed.',
    deliveryContent,
    faq: [
      { question: 'Is this proven software?', answer: 'No. It is a starter toolkit for testing the workflow.' },
      { question: 'Are results guaranteed?', answer: 'No. Measure outcomes in your own process.' },
      { question: 'Who is it for?', answer: opportunity.customer },
    ],
    acquisitionPlan: ['Review the public communities and directories listed in the validation experiment.', 'Ask moderators before posting where required.', 'Invite opt-in feedback; do not send unsolicited bulk messages.'],
    validationChecklist: ['Interview at least five target buyers.', 'Ask what they use now and what it costs.', 'Ask for a paid pilot commitment.', 'Count only verified payments as sales.'],
    legalNotes: ['Check rights to included material and data.', 'Confirm consumer, privacy, tax and invoicing obligations before selling.', 'Do not invent testimonials or performance claims.'],
    status: 'draft', createdAt: now, updatedAt: now,
  };
}

export async function buildValidationAsset(opportunity: Opportunity) {
  const db = redis();
  const productKey = 'zero:product:opportunity:' + opportunity.id;
  const productId = await db.get<string>(productKey);
  let product = productId ? await getProduct(productId) : null;
  let createdProduct = false;
  if (!product) {
    product = makeProduct(opportunity);
    await saveProduct(product);
    await db.set(productKey, product.id, { ex: 60 * 60 * 24 * 180 });
    createdProduct = true;
  }

  const validationKey = 'zero:validation:product:' + product.id;
  let validationId = await db.get<string>(validationKey);
  let experiment = validationId ? await db.get<Record<string, unknown>>('zero:validation:' + validationId) : null;
  let createdExperiment = false;
  let acquisitionTargets: { title: string; url: string; snippet: string; source: string }[] = [];
  if (!experiment) {
    const query = opportunity.customer + ' ' + opportunity.problem + ' professional communities forums directories associations';
    try {
      const research = await collectResearch(query);
      acquisitionTargets = research.evidence.slice(0, 8).map(item => ({
        title: item.title, url: item.url, snippet: item.snippet, source: item.source,
      }));
    } catch (error) {
      console.warn('Acquisition channel discovery failed:', error instanceof Error ? error.message : 'unknown error');
    }
    const id = randomUUID().replace(/-/g, '');
    experiment = {
      id, productId: product.id, opportunityId: opportunity.id, title: product.title,
      description: product.description, targetBuyer: product.targetBuyer,
      priceUsd: product.priceUsd, priceEur: product.priceEur,
      acquisitionTargets, status: 'collecting_interest', createdAt: new Date().toISOString(),
      validationNote: 'Public channel discovery is not customer contact. Interest is not a purchase; paid conversions are counted only from confirmed orders.',
    };
    await db.set('zero:validation:' + id, JSON.stringify(experiment), { ex: 60 * 60 * 24 * 180 });
    await db.lpush('zero:validation:list', id);
    await db.ltrim('zero:validation:list', 0, 49);
    await db.set(validationKey, id, { ex: 60 * 60 * 24 * 180 });
    validationId = id;
    createdExperiment = true;
  } else {
    acquisitionTargets = (experiment.acquisitionTargets as typeof acquisitionTargets) ?? [];
  }

  const rows = await db.lrange<string>('zero:validation:leads:' + validationId, 0, 499);
  const leads = rows.map(row => typeof row === 'string' ? JSON.parse(row) as { willingness?: string } : row as { willingness?: string });
  const yes = leads.filter(lead => lead.willingness === 'yes').length;
  const maybe = leads.filter(lead => lead.willingness === 'maybe').length;
  const no = leads.filter(lead => lead.willingness === 'no').length;
  const orderIds = await db.lrange<string>('zero:orders', 0, 199);
  const orders = await Promise.all(orderIds.map(id => db.get<Record<string, unknown>>('zero:order:' + id)));
  const paidOrders = orders.filter(order => order && order.productId === product!.id && order.deliveryStatus === 'sent').length;
  const decision = paidOrders > 0 ? 'paid_demand_observed'
    : leads.length >= 5 && yes / leads.length >= 0.4 ? 'promising_interest_requires_paid_pilot'
    : leads.length >= 5 ? 'revise_or_stop_before_more_build' : 'collecting_interest';
  const updatedExperiment = {
    ...experiment, leadCount: leads.length, willingness: { yes, maybe, no },
    paidOrders, decision, updatedAt: new Date().toISOString(),
  };
  await db.set('zero:validation:' + validationId, JSON.stringify(updatedExperiment), { ex: 60 * 60 * 24 * 180 });

  return {
    product, experiment: updatedExperiment, createdProduct, createdExperiment,
    validationUrl: '/validate/' + validationId,
    salesUrl: '/p/' + product.id,
    acquisitionTargets,
  };
}

export async function getValidationExperiments() {
  const db = redis();
  const ids = await db.lrange<string>('zero:validation:list', 0, 49);
  const experiments = await Promise.all(ids.map(async id => {
    const experiment = await db.get<Record<string, unknown>>('zero:validation:' + id);
    if (!experiment) return null;
    const rows = await db.lrange<string>('zero:validation:leads:' + id, 0, 499);
    const leads = rows.map(row => typeof row === 'string' ? JSON.parse(row) as { willingness?: string } : row as { willingness?: string });
    const yes = leads.filter(lead => lead.willingness === 'yes').length;
    const maybe = leads.filter(lead => lead.willingness === 'maybe').length;
    const no = leads.filter(lead => lead.willingness === 'no').length;
    return { ...experiment, leadCount: leads.length, willingness: { yes, maybe, no } };
  }));
  return experiments.filter(Boolean);
}
