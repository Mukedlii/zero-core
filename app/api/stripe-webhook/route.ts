import { NextRequest,NextResponse } from 'next/server';
import { createHmac,timingSafeEqual } from 'node:crypto';
import { redis } from '@/lib/store';
import { getProduct } from '@/lib/products';
export const runtime='nodejs';
function validSignature(raw:string,header:string,secret:string){
 const parts=header.split(',').map(x=>x.split('='));const timestamp=parts.find(x=>x[0]==='t')?.[1];
 const signatures=parts.filter(x=>x[0]==='v1').map(x=>x[1]);
 if(!timestamp||!/^\d+$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300)return false;
 const expected=createHmac('sha256',secret).update(timestamp+'.'+raw).digest('hex');
 return signatures.some(value=>{const a=Buffer.from(value,'hex'),b=Buffer.from(expected,'hex');return a.length===b.length&&timingSafeEqual(a,b);});
}
function esc(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));}
export async function POST(request:NextRequest){
 const secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret)return NextResponse.json({error:'Webhook is not configured'},{status:503});
 const raw=await request.text(),signature=request.headers.get('stripe-signature')??'';
 if(!validSignature(raw,signature,secret))return NextResponse.json({error:'Invalid signature'},{status:400});
 let event:any;try{event=JSON.parse(raw);}catch{return NextResponse.json({error:'Invalid event'},{status:400});}
 if(event.type!=='checkout.session.completed')return NextResponse.json({received:true});
 const session=event.data?.object??{},productId=session.metadata?.productId,email=session.customer_details?.email??session.customer_email;
 if(!productId||!email||session.payment_status!=='paid')return NextResponse.json({error:'Paid session missing product or customer details'},{status:400});
 const orderId=String(session.id??event.id),db=redis(),orderKey='zero:order:'+orderId;
 const already=await db.set('zero:fulfilled:'+orderId,'processing',{nx:true,ex:60*60*24*30});
 if(already!=='OK')return NextResponse.json({received:true,duplicate:true});
 try{
  const product=await getProduct(productId);if(!product)throw new Error('Purchased product no longer exists');
  const html='<h1>Thank you for your purchase</h1><p>Your digital product: <strong>'+esc(product.title)+'</strong></p><pre style="white-space:pre-wrap;font-family:Arial,sans-serif">'+esc(product.deliveryContent)+'</pre><p>Keep this email for your records.</p>';
  let delivered=false;
  if(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM){
   const mail=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:'Your purchase: '+product.title,html}),cache:'no-store'});
   delivered=mail.ok;if(!mail.ok)throw new Error('Payment confirmed but delivery email failed: '+(await mail.text()).slice(0,300));
  }
  await db.set(orderKey,JSON.stringify({id:orderId,productId,email,amountTotal:session.amount_total,currency:session.currency,paidAt:new Date().toISOString(),deliveryStatus:delivered?'sent':'pending_email_configuration'}),{ex:60*60*24*365});
  await db.set('zero:fulfilled:'+orderId,delivered?'sent':'paid_pending_delivery',{ex:60*60*24*30});
  return NextResponse.json({received:true,delivered});
 }catch(error){await db.del('zero:fulfilled:'+orderId);return NextResponse.json({error:error instanceof Error?error.message:'Fulfillment failed'},{status:500});}
}
