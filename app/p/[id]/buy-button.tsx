'use client';
import {useState} from 'react';
export default function BuyButton({productId}:{productId:string}){
 const [email,setEmail]=useState(''),[currency,setCurrency]=useState('USD'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function checkout(){
  setBusy(true);setError('');
  try{const response=await fetch('/api/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productId,email,currency})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Checkout failed');
   if(typeof data.url!=='string')throw new Error('Payment provider did not return a checkout link');
   window.location.assign(data.url);
  }catch(e){setError(e instanceof Error?e.message:'Checkout unavailable');setBusy(false);}
 }
 async function cryptoCheckout(){
  setBusy(true);setError('');
  try{const response=await fetch('/api/crypto-checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productId,email,currency})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Crypto checkout failed');
   if(typeof data.url!=='string')throw new Error('Crypto provider did not return an invoice link');
   window.location.assign(data.url);
  }catch(e){setError(e instanceof Error?e.message:'Crypto checkout unavailable');setBusy(false);}
 }
 return <div style={{display:'grid',gap:12,maxWidth:440,marginTop:24}}>
  <label style={{fontSize:13,color:'#aab7c4'}}>Email for instant delivery</label>
  <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" style={{padding:14,borderRadius:8,border:'1px solid #354354',background:'#0b1118',color:'#fff'}}/>
  <label style={{fontSize:13,color:'#aab7c4'}}>Currency</label>
  <select value={currency} onChange={e=>setCurrency(e.target.value)} style={{padding:14,borderRadius:8,border:'1px solid #354354',background:'#0b1118',color:'#fff'}}><option value="USD">USD</option><option value="EUR">EUR</option></select>
  <button onClick={checkout} disabled={busy||!/^\S+@\S+\.\S+$/.test(email)} style={{padding:15,border:0,borderRadius:8,background:'#a4f26b',color:'#10170e',fontWeight:700,opacity:busy ? 0.6 : 1}}>{busy?'Opening secure checkout…':'Pay by card (Stripe)'}</button>
  <button onClick={cryptoCheckout} disabled={busy||!/^\S+@\S+\.\S+$/.test(email)} style={{padding:15,border:'1px solid #49683e',borderRadius:8,background:'#18251a',color:'#a4f26b',fontWeight:700,opacity:busy ? 0.6 : 1}}>Pay with cryptocurrency</button>
  {error?<p role="alert" style={{color:'#f1a08f',fontSize:13}}>{error}</p>:null}
  <small style={{color:'#7f8b9b',lineHeight:1.6}}>Card payments use Stripe; crypto payments use NOWPayments. Digital delivery is sent to this email after a confirmed payment.</small>
 </div>;
}
