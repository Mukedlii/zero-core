import {NextRequest,NextResponse} from 'next/server';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {redis} from '@/lib/store';
import {deliverDigitalProduct} from '@/lib/fulfillment';
export const runtime='nodejs';
type Payload=Record<string,unknown>;
function sortObject(value:unknown):unknown{
 if(Array.isArray(value))return value.map(sortObject);
 if(value&&typeof value==='object')return Object.keys(value).sort().reduce((out:Payload,key)=>{out[key]=sortObject((value as Payload)[key]);return out;},{});
 return value;
}
function verify(payload:Payload,signature:string,secret:string){
 if(!signature)return false;
 const serialized=JSON.stringify(sortObject(payload));if(typeof serialized!=='string')return false;
 const expected=createHmac('sha512',secret.trim()).update(serialized).digest('hex');
 const a=Buffer.from(signature,'hex'),b=Buffer.from(expected,'hex');
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function POST(request:NextRequest){
 const secret=process.env.NOWPAYMENTS_IPN_SECRET;if(!secret)return NextResponse.json({error:'IPN is not configured'},{status:503});
 const signature=request.headers.get('x-nowpayments-sig')??'';
 let payload:Payload;try{const parsed:unknown=await request.json();if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Invalid callback object');payload=parsed as Payload;}catch{return NextResponse.json({error:'Invalid callback body'},{status:400});}
 if(!verify(payload,signature,secret))return NextResponse.json({error:'Invalid IPN signature'},{status:400});
 const orderId=String(payload.order_id??''),status=String(payload.payment_status??'');
 if(!orderId||!/^[0-9a-f-]{36}$/i.test(orderId))return NextResponse.json({error:'Missing order ID'},{status:400});
 const db=redis(),order=await db.get<Payload>('zero:order:'+orderId);
 if(!order||order.provider!=='nowpayments')return NextResponse.json({error:'Unknown order'},{status:404});
 if(!Number.isFinite(Number(payload.price_amount))||Math.abs(Number(payload.price_amount)-Number(order.amount))>0.01||String(payload.price_currency??'').toLowerCase()!==String(order.currency).toLowerCase())return NextResponse.json({error:'Payment amount or currency does not match the stored order'},{status:400});
 if(status==='finished'&&['failed','refunded','expired'].includes(String(order.providerStatus??order.deliveryStatus)))return NextResponse.json({error:'Payment order is already marked as failed, refunded or expired'},{status:409});
 if(status==='finished'){
  await db.set('zero:order:'+orderId,JSON.stringify({...order,providerStatus:'finished',providerPaymentId:payload.payment_id??null,updatedAt:new Date().toISOString()}),{ex:60*60*24*365});
  try{const result=await deliverDigitalProduct({orderId,productId:String(order.productId??''),email:String(order.email??''),amount:Number(payload.price_amount??order.amount),currency:String(payload.price_currency??order.currency),provider:'nowpayments'});return NextResponse.json({received:true,delivered:result.delivered});}
  catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Fulfillment failed'},{status:500});}
 }
 if(['failed','refunded','expired'].includes(status)){
  await db.set('zero:order:'+orderId,JSON.stringify({...order,providerStatus:status,deliveryStatus:status,updatedAt:new Date().toISOString()}),{ex:60*60*24*365});
 }
 return NextResponse.json({received:true,status});
}
