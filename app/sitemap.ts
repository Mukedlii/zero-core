import type { MetadataRoute } from 'next';
import { listProducts } from '@/lib/products';
import { listMarketingResources } from '@/lib/marketing';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base=(process.env.APP_URL||'https://zero-core-nine.vercel.app').replace(/\/$/,'');
 const [products,resources]=await Promise.all([listProducts(),listMarketingResources()]);
 return [
  {url:base+'/marketplace',lastModified:new Date(),changeFrequency:'daily',priority:0.9},
  ...products.filter(p=>p.status==='live').map(p=>({url:base+'/p/'+p.id,lastModified:new Date(p.updatedAt),changeFrequency:'weekly' as const,priority:0.8})),
  ...resources.map(r=>({url:base+'/resources/'+r.productId+'/'+r.slug,lastModified:new Date(r.createdAt),changeFrequency:'monthly' as const,priority:0.6})),
 ];
}