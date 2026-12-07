import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {randomUUID,createHash} from 'node:crypto';
import {redis} from '@/lib/store';
import {missingCommerceEnv} from '@/lib/config';
import {getProduct} from '@/lib/products';
export const runtime='nodejs';
export async function POST(request:NextRequest){
 const legalMissing=missingCommerceEnv();if(legalMissing.length)return NextResponse.json({error:'Commercial checkout is disabled until seller identity and legal policies are configured.',missing:legalMissing},{status:503});
 if(!process.env.NOWPAYMENTS_API_KEY||!process.env.NOWPAYMENTS_IPN_SECRET||!process.env.APP_URL||!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)
  return NextResponse.json({error:'Crypto checkout is not ready. Configure NOWPayments API/IPN keys, APP_URL and email delivery first.'},{status:503});
 let body:{productId?:string;email?:string;currency?:string;termsAccepted?:boolean;immediateDeliveryConsent?:boolean}={};try{body=await request.json();}catch{return NextResponse.json({error:'Invalid request'},{status:400});}
 const id=body.productId??'',email=body.email??'',currency=(body.currency??'USD').toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(id)||!/^\S+@\S+\.\S+$/.test(email)||!['usd','eur'].includes(currency)||body.termsAccepted!==true||body.immediateDeliveryConsent!==true)return NextResponse.json({error:'Valid product, email, currency, terms acceptance and immediate digital-delivery consent are required'},{status:400});
 const ipHash=createHash('sha256').update((request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64)).digest('hex').slice(0,24),key='zero:cryptocheckout:'+ipHash;
 try{const n=await redis().incr(key);if(n===1)await redis().expire(key,3600);if(n>8)return NextResponse.json({error:'Too many checkout attempts. Try later.'},{status:429});}catch{return NextResponse.json({error:'Checkout protection temporarily unavailable'},{status:503});}
 const product=await getProduct(id);if(!product)return NextResponse.json({error:'Product not found'},{status:404});
 if(product.status!=='live')return NextResponse.json({error:'This product has not passed the publication checks and is not available for purchase.'},{status:409});
 const amount=currency==='usd'?product.priceUsd:product.priceEur;
 if(!Number.isFinite(amount)||amount<5||amount>500)return NextResponse.json({error:'Product price is outside allowed checkout limits'},{status:400});
 const orderId=randomUUID(),base=process.env.APP_URL.replace(/\/$/,'');
 const payload={price_amount:amount,price_currency:currency,order_id:orderId,order_description:product.title.slice(0,200),ipn_callback_url:base+'/api/nowpayments-webhook',success_url:base+'/?payment=crypto_success',cancel_url:base+'/p/'+product.id};
 const db=redis(),orderKey='zero:order:'+orderId;
 const order={id:orderId,productId:id,email,amount,currency,provider:'nowpayments',invoiceId:null,deliveryStatus:'invoice_pending',termsAcceptedAt:new Date().toISOString(),immediateDeliveryConsentAt:new Date().toISOString(),acceptedTermsUrl:process.env.TERMS_URL,acceptedPrivacyUrl:process.env.PRIVACY_POLICY_URL,acceptedRefundUrl:process.env.REFUND_POLICY_URL,sellerLegalName:process.env.SELLER_LEGAL_NAME,sellerAddress:process.env.SELLER_ADDRESS,sellerEmail:process.env.SELLER_EMAIL,consentIp:ipHash,consentUserAgent:request.headers.get('user-agent')??'',createdAt:new Date().toISOString()};
 await db.set(orderKey,JSON.stringify(order),{ex:60*60*24*30});await db.lpush('zero:orders',orderId);await db.ltrim('zero:orders',0,199);
 let response:Response,data:Record<string,unknown>={};
 try{
  response=await fetch('https://api.nowpayments.io/v1/invoice',{method:'POST',headers:{'x-api-key':process.env.NOWPAYMENTS_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(20000)});
  data=await response.json().catch(()=>({})) as Record<string,unknown>;
 }catch(error){
  await db.set(orderKey,JSON.stringify({...order,deliveryStatus:'invoice_failed',invoiceError:error instanceof Error?error.message:'NOWPayments request failed'}),{ex:60*60*24*30});
  return NextResponse.json({error:'NOWPayments invoice request failed. No payment should be made for this order.'},{status:502});
 }
 if(!response.ok||typeof data.invoice_url!=='string'){
  await db.set(orderKey,JSON.stringify({...order,deliveryStatus:'invoice_failed',invoiceError:typeof data.message==='string'?data.message:'Invoice creation failed'}),{ex:60*60*24*30});
  return NextResponse.json({error:'NOWPayments could not create an invoice',detail:typeof data.message==='string'?data.message:'Check merchant account and supported currencies'},{status:502});
 }
 await db.set(orderKey,JSON.stringify({...order,invoiceId:data.id??null,deliveryStatus:'awaiting_payment'}),{ex:60*60*24*30});
 return NextResponse.json({url:data.invoice_url});
}
