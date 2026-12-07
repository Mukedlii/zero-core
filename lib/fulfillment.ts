import { randomUUID } from 'node:crypto';
import { redis } from './store';
import { getProduct } from './products';
type StoredOrder={id?:string;deliveryStatus?:string;paidAt?:string;[key:string]:unknown};
function esc(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));}
export async function deliverDigitalProduct(input:{orderId:string;productId:string;email:string;amount:number;currency:string;provider:string}){
 const db=redis(),lockKey='zero:fulfillment:lock:'+input.orderId,lock=randomUUID(),orderKey='zero:order:'+input.orderId;
 const acquired=await db.set(lockKey,lock,{nx:true,ex:240});
 if(acquired!=='OK'){
  const existing=await db.get<StoredOrder>(orderKey);
  if(existing?.deliveryStatus==='sent')return {delivered:true,duplicate:true};
  throw new Error('Order fulfillment is already running');
 }
 try{
  const existing=await db.get<StoredOrder>(orderKey);
  if(existing?.deliveryStatus==='sent')return {delivered:true,duplicate:true};
  const product=await getProduct(input.productId);if(!product)throw new Error('Purchased product no longer exists');
  const deliveryTitle = typeof existing?.productTitle === 'string' ? existing.productTitle : product.title;
  const deliveryContent = typeof existing?.deliveryContent === 'string' ? existing.deliveryContent : product.deliveryContent;
  const order={...(existing??{}),...input,id:input.orderId,productTitle:deliveryTitle,deliveryContent,paidAt:existing?.paidAt??new Date().toISOString(),deliveryStatus:'sending'};
  await db.set(orderKey,JSON.stringify(order),{ex:60*60*24*365});
  if(!existing){await db.lpush('zero:orders',input.orderId);await db.ltrim('zero:orders',0,199);}
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error('Payment confirmed but email delivery is not configured');
  const html='<h1>Thank you for your purchase</h1><p>Your digital product: <strong>'+esc(deliveryTitle)+'</strong></p><pre style="white-space:pre-wrap;font-family:Arial,sans-serif">'+esc(deliveryContent)+'</pre><p>Keep this email for your records.</p>';
  const mail=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'zero-core-order-delivery-'+input.orderId},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[input.email],subject:'Your purchase: '+deliveryTitle,html}),cache:'no-store'});
  if(!mail.ok)throw new Error('Payment confirmed but delivery email failed: '+(await mail.text()).slice(0,250));
  await db.set(orderKey,JSON.stringify({...order,deliveryStatus:'sent',deliveredAt:new Date().toISOString()}),{ex:60*60*24*365});
  return {delivered:true,duplicate:false};
 }catch(error){
  const current=await db.get<StoredOrder>(orderKey);
  if(current)await db.set(orderKey,JSON.stringify({...current,deliveryStatus:'delivery_failed',deliveryError:error instanceof Error?error.message:'Unknown error'}),{ex:60*60*24*365});
  throw error;
 }finally{const current=await db.get<string>(lockKey);if(current===lock)await db.del(lockKey);}
}
