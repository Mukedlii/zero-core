import { notFound } from 'next/navigation';
import { getProduct } from '@/lib/products';
import BuyButton from './buy-button';
import { getMarketingResources } from '@/lib/marketing';
import { commerceReadiness } from '@/lib/config';

export const dynamic = 'force-dynamic';

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part,
  );
}

function renderSalesPage(markdown: string) {
  return markdown.split('\n').map((line, index) => {
    const value = line.trim();
    if (!value) return null;
    if (value.startsWith('# ')) return <h2 key={index} style={{fontSize:26,margin:'22px 0 10px'}}>{renderInline(value.slice(2))}</h2>;
    if (value.startsWith('## ')) return <h3 key={index} style={{fontSize:19,margin:'18px 0 8px'}}>{renderInline(value.slice(3))}</h3>;
    if (value.startsWith('- ')) return <div key={index} style={{paddingLeft:14,margin:'7px 0'}}>• {renderInline(value.slice(2))}</div>;
    if (/^\d+\.\s/.test(value)) return <div key={index} style={{paddingLeft:14,margin:'7px 0'}}>{renderInline(value)}</div>;
    return <p key={index} style={{margin:'9px 0',lineHeight:1.75}}>{renderInline(value)}</p>;
  });
}


export default async function PublicProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{32}$/.test(id)) notFound();
  const product = await getProduct(id);
  if (!product) notFound();
  const resources = await getMarketingResources(id);
  const commerce = commerceReadiness();
  const commerceReady = commerce.checkoutReady;

  return (
    <main style={{ minHeight: '100vh', background: '#090c11', color: '#e9eef5', fontFamily: 'Arial,sans-serif', padding: '48px 20px' }}>
      <article style={{ maxWidth: 820, margin: '0 auto', padding: 32, background: '#10151d', border: '1px solid #283342', borderRadius: 16 }}>
        <div style={{ fontSize: 11, letterSpacing: 2, color: '#a4f26b' }}>ZERO CORE DIGITAL STUDIO</div>
        <h1 style={{ fontSize: 'clamp(32px,6vw,52px)', lineHeight: 1.08, margin: '18px 0' }}>{product.title}</h1>
        <p style={{ fontSize: 18, lineHeight: 1.7, color: '#aab7c4' }}>{product.description}</p>
        <section style={{ color: '#d4dde6', marginTop: 28 }}>{renderSalesPage(product.salesPageMarkdown)}</section>
        {resources.length ? (
          <section style={{ borderTop: '1px solid #283342', marginTop: 32, paddingTop: 24 }}>
            <h2>Free practical guides</h2>
            <ul>{resources.map(resource => <li key={resource.id} style={{ margin: '10px 0' }}><a href={'/resources/' + id + '/' + resource.slug} style={{ color: '#7ce6d0' }}>{resource.title} →</a></li>)}</ul>
          </section>
        ) : null}
        {product.status === 'live' && commerceReady ? (
          <section style={{ borderTop: '1px solid #283342', marginTop: 32, paddingTop: 24 }}>
            <h2>Get instant access</h2>
            <p style={{ color: '#aab7c4' }}>One-time purchase. Choose USD or EUR at checkout.</p>
            <p style={{ fontSize: 28, fontWeight: 700, color: '#a4f26b' }}>{product.priceUsd} USD <span style={{ fontSize: 15, color: '#aab7c4' }}>or {product.priceEur} EUR</span></p>
            <div style={{fontSize:13,color:'#aab7c4',lineHeight:1.7,marginBottom:16}}>
              <strong>Seller:</strong> {process.env.SELLER_LEGAL_NAME || 'Not configured'}<br/>
              <strong>Address:</strong> {process.env.SELLER_ADDRESS || 'Not configured'}<br/>
              <strong>Contact:</strong> {process.env.SELLER_EMAIL || 'Not configured'}
            </div>
            <BuyButton productId={product.id} bankEnabled={commerce.bankTransferReady} cryptoEnabled={commerce.cryptoReady} legalLinks={{
              privacy: process.env.PRIVACY_POLICY_URL || '/legal',
              terms: process.env.TERMS_URL || '/legal',
              refunds: process.env.REFUND_POLICY_URL || '/legal',
            }} />
          </section>
        ) : (
          <section style={{ borderTop: '1px solid #283342', marginTop: 32, paddingTop: 24 }}>
            <h2>{product.status === 'live' ? 'Commercial checkout is not open yet' : 'Early validation — not for sale yet'}</h2>
            <p style={{ color: '#aab7c4' }}>{product.status === 'live' ? 'The product passed content checks, but checkout stays disabled until the seller identity and legal policies are configured.' : 'This product is still being checked for completeness and usefulness. Checkout is disabled until it passes the publication gate.'}</p>
          </section>
        )}
        <p style={{ fontSize: 11, color: '#657384', marginTop: 36 }}>Digital product. Review the product description and terms before purchase. No earnings or business outcome is guaranteed.</p>
      </article>
    </main>
  );
}
