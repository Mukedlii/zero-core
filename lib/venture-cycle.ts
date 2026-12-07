import { randomUUID } from 'node:crypto';
import { collectResearch } from './research-sources';
import { redis } from './store';
import { getOpportunityPipeline } from './autonomy';
import { getProduct, saveProduct, updateProduct } from './products';
import { generateVentureProduct } from './product-generator';
import { publishMarketingKit } from './marketing';

type Opportunity = Awaited<ReturnType<typeof getOpportunityPipeline>>[number];

function passesAutomatedProductGate(product: Awaited<ReturnType<typeof generateVentureProduct>>['product']) {
  const delivery = product.deliveryContent.trim();
  const tokens = delivery.toLocaleLowerCase().match(/[\\p{L}\\p{N}]{3,}/gu) ?? [];
  const uniqueRatio = tokens.length ? new Set(tokens).size / tokens.length : 0;
  const deliveryHeadings = (delivery.match(/^#{1,3}\\s/gm) ?? []).length;
  const salesHeadings = (product.salesPageMarkdown.match(/^#{1,3}\\s/gm) ?? []).length;
  const placeholders = /\\[(?:insert|add|your|company|example here)[^\\]]*\\]|lorem ipsum|\\bTODO\\b|\\bTBD\\b/i.test(delivery + '\\n' + product.salesPageMarkdown);
  return product.generationMode === 'ai'
    && product.description.trim().length >= 100
    && product.salesPageMarkdown.trim().length >= 800
    && salesHeadings >= 2
    && delivery.length >= 4000
    && tokens.length >= 450
    && uniqueRatio >= 0.28
    && deliveryHeadings >= 4
    && !placeholders
    && product.deliverables.length >= 4
    && product.faq.length >= 3
    && product.faq.every(item => item.question.trim().length >= 10 && item.answer.trim().length >= 35)
    && product.legalNotes.length >= 2;
}

export async function buildValidationAsset(opportunity: Opportunity) {
  const db = redis();
  const productKey = 'zero:product:opportunity:' + opportunity.id;
  const productId = await db.get<string>(productKey);
  let product = productId ? await getProduct(productId) : null;
  let createdProduct = false;
  if (!product) {
    const generated = await generateVentureProduct(opportunity);
    product = generated.product;
    product.status = passesAutomatedProductGate(product) ? 'live' : 'draft';
    await saveProduct(product);
    await db.set(productKey, product.id, { ex: 60 * 60 * 24 * 180 });
    createdProduct = true;
  } else if (product.generationMode !== 'ai' && product.status === 'live') {
    // Older template-only products must not remain purchasable after the publication gate is introduced.
    product.status = 'draft';
    await updateProduct(product);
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

  const marketingResources = product.status === 'live' ? await publishMarketingKit(product) : [];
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
    acquisitionTargets, marketingResources,
    publicationStatus: product.status,
  };
}

export async function getValidationExperiments() {
  const db = redis();
  const ids = await db.lrange<string>('zero:validation:list', 0, 49);
  const experiments = await Promise.all(ids.map(async id => {
    const experiment = await db.get<Record<string, unknown>>('zero:validation:' + id);
    if (!experiment) return null;
    const leadCount = await db.llen('zero:validation:leads:' + id);
    return {
      ...experiment,
      leadCount,
      willingness: experiment.willingness ?? { yes: 0, maybe: 0, no: 0 },
    };
  }));
  return experiments.filter(Boolean);
}
