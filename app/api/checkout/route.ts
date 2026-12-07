import { NextRequest,NextResponse } from 'next/server';
import { redis } from '@/lib/store';
import { getProduct } from '@/lib/products';
export const runtime='nodejs';
export async function POST(request:NextRequest){
 if(!process.env.STRIPE_SECRET_KEY||!process.env.STRIPE_WEBHOOK_SECRET||!process.env.APP_URL||!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM) return NextResponse.json({error:'Checkout is locked until Stripe webhooks and email delivery are configured.'},{status:503});
 let body:{productId?:string;email?:string;currency?:string}={};try{body=await request.json();}catch{return NextResponse.json({error:'Invalid request'},{status:400});}
 const id=body.productId??'',email=body.email??'',currency=(body.currency??'USD').toUpperCase();
 if(!/^[a-f0-9]{32}$/.test(id)||!/^\S+@\S+\.\S+$/.test(email)||!['USD','EUR'].includes(currency))return NextResponse.json({error:'Valid product, email and USD/EUR currency are required'},{status:400});
 const ip=(request.headers.get('x-forwarded-for')??'unknown').split(',')[0].trim().slice(0,64),key='zero:checkout:'+ip;
 try{const n=await redis().incr(key);if(n===1)await redis().expire(key,3600);if(n>10)return NextResponse.json({error:'Too many checkout attempts. Try later.'},{status:429});}catch{return NextResponse.json({error:'Checkout protection temporarily unavailable'},{status:503});}
 const product=await getProduct(id);if(!product)return NextResponse.json({error:'Product not found'},{status:404});
 const amount=Math.round((currency==='USD'?product.priceUsd:product.priceEur)*100);
 if(!Number.isSafeInteger(amount)||amount<500||amount>50000)return NextResponse.json({error:'Product price is outside allowed checkout limits'},{status:400});
 const appUrl=process.env.APP_URL.replace(/\/$/,'');
 const params=new URLSearchParams();
 params.set('mode','payment');params.set('payment_method_types[0]','card');params.set('success_url',appUrl+'/?payment=success&session_id={CHECKOUT_SESSION_ID}');
 params.set('cancel_url',appUrl+'/?payment=cancelled');params.set('customer_email',email);
 params.set('line_items[0][quantity]','1');params.set('line_items[0][price_data][currency]',currency.toLowerCase());
 params.set('line_items[0][price_data][unit_amount]',String(amount));
 params.set('line_items[0][price_data][product_data][name]',product.title);
 params.set('line_items[0][price_data][product_data][description]',product.description.slice(0,500));
 params.set('metadata[productId]',product.id);
 const response=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded'},body:params.toString(),cache:'no-store'});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||typeof data.url!=='string')return NextResponse.json({error:'Payment provider could not create checkout',detail:typeof data.error?.message==='string'?data.error.message:'Unknown provider error'},{status:502});
 return NextResponse.json({url:data.url});
}
