'use client';
import {useState} from 'react';
type TransferInfo={orderId:string;reference:string;amount:number;currency:string;accountName:string;iban:string;bic:string;bankName:string;message:string};
type LegalLinks={privacy:string;terms:string;refunds:string};
export default function BuyButton({productId,bankEnabled,cryptoEnabled,legalLinks}:{productId:string;bankEnabled:boolean;cryptoEnabled:boolean;legalLinks:LegalLinks}){
 const [email,setEmail]=useState(''),[currency,setCurrency]=useState('USD'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[transfer,setTransfer]=useState<TransferInfo|null>(null);
 const [termsAccepted,setTermsAccepted]=useState(false),[immediateDeliveryConsent,setImmediateDeliveryConsent]=useState(false);
 const canCheckout=/^\S+@\S+\.\S+$/.test(email)&&termsAccepted&&immediateDeliveryConsent&&!busy;
 const payload=()=>({productId,email,currency,termsAccepted,immediateDeliveryConsent});
 async function checkout(){
  setBusy(true);setError('');
  try{const response=await fetch('/api/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload())});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Checkout failed');
   setTransfer(data as TransferInfo);setBusy(false);
  }catch(e){setError(e instanceof Error?e.message:'Checkout unavailable');setBusy(false);}
 }
 async function cryptoCheckout(){
  setBusy(true);setError('');
  try{const response=await fetch('/api/crypto-checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload())});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Crypto checkout failed');
   if(typeof data.url!=='string')throw new Error('Crypto provider did not return an invoice link');
   window.location.assign(data.url);
  }catch(e){setError(e instanceof Error?e.message:'Crypto checkout unavailable');setBusy(false);}
 }
 return <div style={{display:'grid',gap:12,maxWidth:440,marginTop:24}}>
  <label style={{fontSize:13,color:'#aab7c4'}}>Email for digital delivery</label>
  <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" style={{padding:14,borderRadius:8,border:'1px solid #354354',background:'#0b1118',color:'#fff'}}/>
  <label style={{fontSize:13,color:'#aab7c4'}}>Currency</label>
  <select value={currency} onChange={e=>setCurrency(e.target.value)} style={{padding:14,borderRadius:8,border:'1px solid #354354',background:'#0b1118',color:'#fff'}}><option value="USD">USD</option><option value="EUR">EUR</option></select>
  <label style={{display:'flex',gap:10,alignItems:'flex-start',fontSize:13,color:'#aab7c4'}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)}/> I have read the <a href={legalLinks.terms} target="_blank" rel="noreferrer">terms</a>, <a href={legalLinks.privacy} target="_blank" rel="noreferrer">privacy notice</a> and <a href={legalLinks.refunds} target="_blank" rel="noreferrer">refund policy</a>, and agree to the terms and refund policy.</label>
  <label style={{display:'flex',gap:10,alignItems:'flex-start',fontSize:13,color:'#aab7c4'}}><input type="checkbox" checked={immediateDeliveryConsent} onChange={e=>setImmediateDeliveryConsent(e.target.checked)}/> I expressly consent to immediate supply of the digital content and acknowledge that I will lose my 14-day right of withdrawal once supply begins, where the statutory digital-content exception applies.</label>
  {bankEnabled?<button onClick={checkout} disabled={!canCheckout} style={{padding:15,border:0,borderRadius:8,background:'#a4f26b',color:'#10170e',fontWeight:700,opacity:canCheckout?1:0.5}}>{busy?'Opening secure checkout…':'Bank transfer (Revolut)'}</button>:null}
  {cryptoEnabled?<button onClick={cryptoCheckout} disabled={!canCheckout} style={{padding:15,border:'1px solid #49683e',borderRadius:8,background:'#18251a',color:'#a4f26b',fontWeight:700,opacity:canCheckout?1:0.5}}>Pay with cryptocurrency</button>:null}
  {transfer?<section style={{padding:16,border:'1px solid #49683e',borderRadius:10,background:'#121d16',display:'grid',gap:9}}><b style={{color:'#a4f26b'}}>Revolut transfer details</b><span>{transfer.bankName} · {transfer.accountName}</span><b style={{fontSize:18,letterSpacing:1}}>{transfer.iban}</b>{transfer.bic?<span>BIC: {transfer.bic}</span>:null}<span>Amount: <b>{transfer.amount.toFixed(2)} {transfer.currency}</b></span><span>Payment reference: <b style={{color:'#a4f26b'}}>{transfer.reference}</b></span><small>{transfer.message}</small><button type="button" onClick={()=>navigator.clipboard.writeText(transfer.iban)} style={{padding:10,borderRadius:7,border:'1px solid #49683e',background:'#18251a',color:'#a4f26b'}}>Copy IBAN</button><button type="button" onClick={()=>navigator.clipboard.writeText(transfer.reference)} style={{padding:10,borderRadius:7,border:'1px solid #49683e',background:'#18251a',color:'#a4f26b'}}>Copy payment reference</button><small>Order ID: {transfer.orderId}</small></section>:null}
  {error?<p role="alert" style={{color:'#f1a08f',fontSize:13}}>{error}</p>:null}
  <small style={{color:'#7f8b9b',lineHeight:1.6}}>Bank transfers are manually verified before delivery. Crypto delivery starts after the payment provider confirms payment. Do not send funds until all legal details are displayed and the terms are accepted.</small>
 </div>;
}
