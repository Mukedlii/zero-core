import { redis } from './store';
export type ProductDraft = {
  id: string; opportunityId: string; title: string; description: string; targetBuyer: string;
  priceUsd: number; priceEur: number; deliverables: string[]; salesPageMarkdown: string;
  deliveryContent: string; faq: { question: string; answer: string }[];
  acquisitionPlan: string[]; validationChecklist: string[]; legalNotes: string[];\n  generationMode?: 'ai' | 'free_template';
  status: 'draft' | 'checkout_ready' | 'live'; createdAt: string; updatedAt: string;
};
const LIST_KEY = 'zero:products';
export async function saveProduct(product: ProductDraft) {
  const db = redis();
  await db.set('zero:product:' + product.id, JSON.stringify(product), { ex: 60 * 60 * 24 * 180 });
  await db.lpush(LIST_KEY, product.id);
  await db.ltrim(LIST_KEY, 0, 49);
}
export async function getProduct(id: string): Promise<ProductDraft | null> {
  return redis().get<ProductDraft>('zero:product:' + id);
}
export async function listProducts(): Promise<ProductDraft[]> {
  const ids = await redis().lrange<string>(LIST_KEY, 0, 49);
  if (!ids.length) return [];
  const rows = await Promise.all(ids.map((id) => getProduct(id)));
  return rows.filter((item): item is ProductDraft => Boolean(item));
}
export async function updateProduct(product: ProductDraft) {
  product.updatedAt = new Date().toISOString();
  await redis().set('zero:product:' + product.id, JSON.stringify(product), { ex: 60 * 60 * 24 * 180 });
}
