import {notFound } from 'next/navigation';
import Link from 'next/link';
import { getProduct } from '@/lib/products';
import { getMarketingResources } from '@/lib/marketing';
export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{id:string;slug:string}>}){
 const {id,slug}=await params;const item=(await getMarketingResources(id)).find(x=>x.slug===slug);
 return item?{title:item.title,description:item.summary}: {title:'Resource not found'};
}
export default async function ResourcePage({params}:{params:Promise<{id:string;slug:string}>}){
 const {id,slug}=await params;const [product,resources]=await Promise.all([getProduct(id),getMarketingResources(id)]);
 const item=resources.find(x=>x.slug===slug);if(!product||!item)notFound();
 return <main style={{minHeight:'100vh',background:'#090c11',color:'#e9eef5',fontFamily:'Arial,sans-serif',padding:'48px 20px'}}>
  <article style={{maxWidth:800,margin:'0 auto',padding:32,background:'#10151d',border:'1px solid #283342',borderRadius:16}}>
   <div style={{fontSize:11,letterSpacing:2,color:'#a4f26b'}}>ZERO CORE / PRACTICAL RESOURCE</div>
   <h1 style={{fontSize:'clamp(32px,6vw,48px)',lineHeight:1.12}}>{item.title}</h1>
   <p style={{fontSize:18,lineHeight:1.7,color:'#aab7c4'}}>{item.summary}</p>
   <div style={{whiteSpace:'pre-wrap',lineHeight:1.85,marginTop:30}}>{item.body}</div>
   <section style={{borderTop:'1px solid #283342',marginTop:34,paddingTop:24}}>
    <h2>Related toolkit: {product.title}</h2><p style={{color:'#aab7c4'}}>{product.description}</p>
    <Link href={'/p/'+product.id} style={{color:'#7ce6d0'}}>View the toolkit →</Link>
   </section>
  </article>
 </main>;
}