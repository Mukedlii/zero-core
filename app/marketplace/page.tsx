import Link from 'next/link';
import { listProducts } from '@/lib/products';
import { commerceReadiness } from '@/lib/config';
export const dynamic='force-dynamic';
export const metadata={title:'ZERO CORE Marketplace — practical digital tools',description:'Practical workflow toolkits and implementation packs. Early-stage products with transparent limitations.'};
export default async function MarketplacePage(){
 const products=await listProducts();
 const commerceReady=commerceReadiness().checkoutReady;
 return <main style={{minHeight:'100vh',background:'#090c11',color:'#e9eef5',fontFamily:'Arial,sans-serif',padding:'48px 20px'}}>
  <div style={{maxWidth:1000,margin:'0 auto'}}>
   <div style={{fontSize:11,letterSpacing:2,color:'#a4f26b'}}>ZERO CORE / PUBLIC MARKETPLACE</div>
   <h1 style={{fontSize:'clamp(34px,6vw,58px)',margin:'16px 0'}}>Practical tools for work that needs doing.</h1>
   <p style={{maxWidth:680,color:'#aab7c4',fontSize:18,lineHeight:1.7}}>Focused digital toolkits, workflow guides and pilot scorecards. Each listing states what is included and what has not yet been independently validated.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:18,marginTop:36}}>
    {products.filter(p=>p.status==='live'&&commerceReady).map(p=><article key={p.id} style={{padding:24,background:'#10151d',border:'1px solid #283342',borderRadius:14}}>
     <div style={{fontSize:10,letterSpacing:1.5,color:'#a4f26b'}}>DIGITAL TOOLKIT</div><h2 style={{fontSize:23,lineHeight:1.2}}>{p.title}</h2><p style={{color:'#aab7c4',lineHeight:1.6}}>{p.description}</p>
     <p style={{fontWeight:700,color:'#a4f26b'}}>{p.priceUsd} USD · {p.priceEur} EUR</p><Link href={'/p/'+p.id} style={{color:'#7ce6d0'}}>View product and details →</Link>
    </article>)}
   </div>
   {!products.some(p=>p.status==='live'&&commerceReady)?<p style={{marginTop:32,color:'#aab7c4'}}>{commerceReady?'No public products yet. The next successful venture cycle will publish the first qualified product here.':'Products are not open for commercial checkout until seller identity and legal policies are configured.'}</p>:null}
   <p style={{marginTop:48,fontSize:12,color:'#657384'}}>Early-stage products. No customer results, earnings or performance outcomes are implied.</p>
  </div>
 </main>;
}