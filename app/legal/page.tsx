import Link from 'next/link';
import { missingCommerceEnv } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Legal information — ZERO CORE' };

export default function LegalPage() {
  const missing = missingCommerceEnv();
  return <main style={{maxWidth:760,margin:'8vh auto',padding:24,fontFamily:'Arial,sans-serif',lineHeight:1.7,color:'#e9eef5',background:'#090c11',minHeight:'80vh'}}>
    <h1>Seller and legal information</h1>
    <p>Commercial checkout remains disabled until the seller identity and the applicable legal documents are configured.</p>
    {missing.length ? <section style={{padding:18,border:'1px solid #8a6532',borderRadius:10,background:'#211b12'}}>
      <h2>Operator setup required</h2>
      <p>Configure these environment variables before accepting payments:</p>
      <ul>{missing.map(item=><li key={item}><code>{item}</code></li>)}</ul>
    </section> : <section>
      <p><strong>Seller:</strong> {process.env.SELLER_LEGAL_NAME}</p>
      <p><strong>Address:</strong> {process.env.SELLER_ADDRESS}</p>
      <p><strong>Contact:</strong> {process.env.SELLER_EMAIL}</p>
      <h2>Policies</h2>
      <ul>
        <li><a href={process.env.PRIVACY_POLICY_URL} rel="noreferrer">Privacy notice</a></li>
        <li><a href={process.env.TERMS_URL} rel="noreferrer">Terms and conditions</a></li>
        <li><a href={process.env.REFUND_POLICY_URL} rel="noreferrer">Refund policy</a></li>
      </ul>
    </section>}
    <p style={{fontSize:12,color:'#94a3b8',marginTop:32}}>This page only checks whether the required seller details and policy links are present. It does not certify that the documents comply with the laws applicable to the seller or buyer. Have the final documents reviewed before commercial launch.</p>
    <Link href="/" style={{color:'#7ce6d0'}}>Back to ZERO CORE</Link>
  </main>;
}
