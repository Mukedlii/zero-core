import { randomUUID } from 'node:crypto';
import { generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import { config } from './config';
import { redis } from './store';
import type { ProductDraft } from './products';

export type VentureOpportunity = {
  id: string; name: string; customer: string; problem: string; solution: string; monetization: string;
};

const openai = createOpenAI({ apiKey: process.env.AI_GATEWAY_API_KEY || 'disabled', baseURL: 'https://ai-gateway.vercel.sh/v1' });
const schema = z.object({
  title: z.string().min(3).max(100),
  description: z.string().min(30).max(500),
  targetBuyer: z.string().min(10).max(300),
  priceUsd: z.number().min(5).max(500),
  priceEur: z.number().min(5).max(500),
  deliverables: z.array(z.string().min(3)).min(3).max(12),
  salesPageMarkdown: z.string().min(300).max(12000),
  deliveryContent: z.string().min(500).max(24000),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })).min(3).max(8),
  acquisitionPlan: z.array(z.string()).min(3).max(8),
  validationChecklist: z.array(z.string()).min(3).max(8),
  legalNotes: z.array(z.string()).min(2).max(6),
});

function freeDraft(opportunity: VentureOpportunity) {
  const title = opportunity.name.slice(0, 100);
  const description = 'A practical validation toolkit for ' + opportunity.customer + '. It focuses on: ' + opportunity.problem;
  const modules = [
    { name: 'Current-state map', purpose: 'Document the existing process, trigger, owner, inputs, outputs and failure points.', fields: ['Process owner', 'Trigger/frequency', 'Inputs and source', 'Current steps', 'Time per case', 'Failure and rework rate'] },
    { name: 'Decision and exception matrix', purpose: 'Make routine decisions repeatable and identify cases requiring human review.', fields: ['Condition', 'Allowed action', 'Required evidence', 'Exception', 'Escalation owner'] },
    { name: 'Implementation checklist', purpose: 'Introduce the proposed workflow in a controlled pilot.', fields: ['Preparation', 'Access and permissions', 'Test case', 'Expected output', 'Reviewer', 'Rollback plan'] },
    { name: 'Outcome tracker', purpose: 'Measure whether the new workflow improves the baseline.', fields: ['Case ID', 'Baseline minutes', 'New minutes', 'Errors', 'Rework', 'Outcome', 'User feedback'] },
  ];
  const deliveryContent = '# ' + title + ' — Implementation Pack\n\n## Intended user\n' + opportunity.customer +
    '\n\n## Problem hypothesis\n' + opportunity.problem +
    '\n\n## Proposed approach\n' + opportunity.solution +
    '\n\n## Module 1 — Current-state map\n' + modules[0].purpose + '\n' + modules[0].fields.map(x => '- ' + x + ':').join('\n') +
    '\n\n## Module 2 — Decision and exception matrix\n' + modules[1].purpose + '\n' + modules[1].fields.map(x => '- ' + x + ':').join('\n') +
    '\n\n## Module 3 — Implementation checklist\n' + modules[2].purpose + '\n' + modules[2].fields.map(x => '- [ ] ' + x).join('\n') +
    '\n\n## Module 4 — Outcome tracker\n' + modules[3].purpose + '\n' + modules[3].fields.map(x => '- ' + x + ':').join('\n') +
    '\n\n## Seven-day pilot\nDay 1: measure the current baseline. Days 2–3: test on three representative cases. Day 4: review exceptions and errors. Day 5: revise the workflow. Days 6–7: repeat the same cases and compare measured outcomes. Stop if quality or compliance worsens.' +
    '\n\n## Buyer interview script\n1. How do you handle this task today?\n2. How often does it occur?\n3. What does delay or error cost?\n4. What have you tried already?\n5. Who approves a purchase?\n6. Would you pay for a pilot? At what price? Why or why not?' +
    '\n\n## Important limitations\nThis is a structured starter pack, not a proven software product. Validate all assumptions, adapt it to your process and do not claim savings until measured.';
  const salesPageMarkdown = '# ' + title + '\n\n' + description +
    '\n\n## What is included\n' + modules.map(m => '- **' + m.name + '** — ' + m.purpose).join('\n') +
    '\n\n## Suggested use\nRun a small, measured pilot before relying on the workflow.\n\n## Honest status\nEarly validation product. No customer outcomes, integrations or savings are claimed.';
  return { title, description, targetBuyer: opportunity.customer, priceUsd: 19, priceEur: 17,
    deliverables: modules.map(m => m.name), salesPageMarkdown, deliveryContent,
    faq: [
      { question: 'Is this software?', answer: 'No. It is an implementation pack and measurement toolkit.' },
      { question: 'Are savings guaranteed?', answer: 'No. Measure the baseline and pilot results in your own process.' },
      { question: 'Who is it for?', answer: opportunity.customer },
    ],
    acquisitionPlan: ['Use the researched public communities and directories as potential distribution channels.', 'Follow each community’s rules and ask moderators before posting where required.', 'Invite opt-in feedback and count only verified payments as revenue.'],
    validationChecklist: ['Interview at least five target buyers.', 'Document current alternatives and measurable pain.', 'Ask for a paid pilot commitment.', 'Track conversion, objections, refunds and delivery time.'],
    legalNotes: ['Check rights to all included material and data.', 'Confirm privacy, consumer, tax and invoicing obligations before sale.', 'Never fabricate testimonials, validation or performance claims.'],
  };
}

export async function generateVentureProduct(opportunity: VentureOpportunity): Promise<{ product: ProductDraft; mode: 'ai' | 'free_template' }> {
  let content: z.infer<typeof schema> = freeDraft(opportunity);
  let mode: 'ai' | 'free_template' = 'free_template';
  if (process.env.AI_GATEWAY_API_KEY) {
    try {
      const db = redis();
      const key = 'zero:product-spend:' + new Date().toISOString().slice(0, 10);
      const spent = Number(await db.get(key) ?? 0);
      const limit = Math.min(config.dailySpendLimitUsd, Number(process.env.PRODUCT_DAILY_LIMIT_USD ?? 1));
      if (spent + 0.15 <= limit) {
        const generated = await generateObject({
          model: openai(config.model), schema,
          system: 'Create a genuinely useful, original digital implementation product. Include complete, actionable worksheets, concrete examples, templates and measurable pilot steps. Do not invent market validation, testimonials, integrations, customer results or guaranteed outcomes. Avoid regulated advice, copyrighted content and spam.',
          prompt: 'Create a substantial ready-to-review digital product using this opportunity. Make it specific, not generic. Include all deliverable content, a clear sales page, realistic pricing, FAQ, acquisition plan, validation checklist and legal review notes. Opportunity: ' + JSON.stringify(opportunity),
          maxOutputTokens: 7000,
        });
        content = generated.object;
        await db.incrbyfloat(key, 0.15);
        await db.expire(key, 172800);
        mode = 'ai';
      }
    } catch (error) {
      console.warn('AI product generation unavailable; using zero-cost implementation pack:', error instanceof Error ? error.message : 'unknown error');
    }
  }
  const now = new Date().toISOString();
  return {
    mode,
    product: {
      ...content, id: randomUUID().replace(/-/g, ''), opportunityId: opportunity.id,
      generationMode: mode, status: 'draft' as const, createdAt: now, updatedAt: now,
    },
  };
}
