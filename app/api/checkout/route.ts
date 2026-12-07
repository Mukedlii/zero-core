import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {randomUUID,createHash} from 'node:crypto';
import {redis} from '@/lib/store';
import {missingCommerceEnv} from '@/lib/config';
import {getProduct} from '@/lib/products';
export const runtime='nodejs';
export async function POST(request:NextRequest){
 const legalMissing=missingCommerceEnv();if(legalMissing.length)return NextResponse.json({error:'Commercial checkout is disabled until seller identity and legal policies are configured.',missing:legalMissing},{status:503});
 const required=['REVOLUT_ACCOUNT_NAME','REVOLUT_IBAN','RESEND_API_KEY','EMAIL_FROM'];
 const missing=required.filter(key=>!process.env[key]);
 if(missing.length)return NextResponse.json({error:'Revolut transfer is not configured: '+missing.join(', ')},{status:503});
 let body:{productId?:string;email?:string;currency?:string;termsAccepted?:boolean;immediateDeliveryConsent?:boolean}={};try{body=await request.json();}catch{return NextResponse.json({error:'Invalid request'},{status:400});}
 const id=body.productId??'',email=body.email??'',currency=(body.currency??'USD').toUpperCase();
 if(!/^[a-f0-9]{32}$/.test(id)||!/^\S+@\S+\.\S+$/.test(email)||!['USD','EUR'].includes(currency)||body.termsAccepted!==true||body.immediateDeliveryConsent!==true)return NextResponse.json({error:'Valid product, email, currency, terms acceptance and immediate digital-delivery consent are required'},{status:400});
 const ipHash=createHash('sha256').update((request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64)).digest('hex').slice(0,24),key='zero:bankcheckout:'+ipHash;
 try{const n=await redis().incr(key);if(n===1)await redis().expire(key,3600);if(n>10)return NextResponse.json({error:'Too many checkout attempts. Try later.'},{status:429});}catch{return NextResponse.json({error:'Checkout protection temporarily unavailable'},{status:503});}
 const product=await getProduct(id);if(!product)return NextResponse.json({error:'Product not found'},{status:404});
 if(product.status!=='live')return NextResponse.json({error:'This product has not passed the publication checks and is not available for purchase.'},{status:409});
 const amount=currency==='USD'?product.priceUsd:product.priceEur;
 if(!Number.isFinite(amount)||amount<5||amount>500)return NextResponse.json({error:'Product price is outside allowed checkout limits'},{status:400});
 const orderId=randomUUID(),reference='ZERO-'+orderId.replace(/-/g,'').slice(0,10).toUpperCase();
 const order={id:orderId,productId:id,email,amount,currency,provider:'revolut_transfer',reference,deliveryStatus:'awaiting_transfer',termsAcceptedAt:new Date().toISOString(),immediateDeliveryConsentAt:new Date().toISOString(),acceptedTermsUrl:process.env.TERMS_URL,acceptedPrivacyUrl:process.env.PRIVACY_POLICY_URL,acceptedRefundUrl:process.env.REFUND_POLICY_URL,sellerLegalName:process.env.SELLER_LEGAL_NAME,sellerAddress:process.env.SELLER_ADDRESS,sellerEmail:process.env.SELLER_EMAIL,consentIp:ipHash,consentUserAgent:request.headers.get('user-agent')??'',createdAt:new Date().toISOString()};
 const db=redis();await db.set('zero:order:'+orderId,JSON.stringify(order),{ex:60*60*24*30});await db.lpush('zero:orders',orderId);await db.ltrim('zero:orders',0,199);
 return NextResponse.json({orderId,reference,amount,currency,accountName:process.env.REVOLUT_ACCOUNT_NAME,iban:process.env.REVOLUT_IBAN,bic:process.env.REVOLUT_BIC??'',bankName:process.env.REVOLUT_BANK_NAME??'Revolut',message:'Transfer the exact amount and include the reference. Your order is delivered after the incoming transfer is verified.'});
}
