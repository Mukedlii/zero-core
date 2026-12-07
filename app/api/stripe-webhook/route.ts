import {NextRequest,NextResponse} from 'next/server';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {deliverDigitalProduct} from '@/lib/fulfillment';
export const runtime='nodejs';
type StripeSession={id?:string;metadata?:Record<string,string|undefined>;customer_details?:{email?:string|null}|null;customer_email?:string|null;payment_status?:string;amount_total?:number|null;currency?:string|null};
type StripeEvent={type?:string;data?:{object?:StripeSession}};
function validSignature(raw:string,header:string,secret:string){
 const parts=header.split(',').map(x=>x.split('=')),timestamp=parts.find(x=>x[0]==='t')?.[1],signatures=parts.filter(x=>x[0]==='v1').map(x=>x[1]);
 if(!timestamp||!/^\d+$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300)return false;
 const expected=createHmac('sha256',secret).update(timestamp+'.'+raw).digest('hex');
 return signatures.some(value=>{const a=Buffer.from(value,'hex'),b=Buffer.from(expected,'hex');return a.length===b.length&&timingSafeEqual(a,b);});
}
export async function POST(request:NextRequest){
 const secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret)return NextResponse.json({error:'Webhook is not configured'},{status:503});
 const raw=await request.text(),signature=request.headers.get('stripe-signature')??'';
 if(!validSignature(raw,signature,secret))return NextResponse.json({error:'Invalid signature'},{status:400});
 let event:StripeEvent;try{event=JSON.parse(raw) as StripeEvent;}catch{return NextResponse.json({error:'Invalid event'},{status:400});}
 if(event.type!=='checkout.session.completed')return NextResponse.json({received:true});
 const session=event.data?.object,productId=session?.metadata?.productId,email=session?.customer_details?.email??session?.customer_email;
 if(!session||!productId||!email||session.payment_status!=='paid')return NextResponse.json({error:'Paid session missing product or customer details'},{status:400});
 try{
  const result=await deliverDigitalProduct({orderId:String(session.id??''),productId,email,amount:Number(session.amount_total??0)/100,currency:String(session.currency??'usd'),provider:'stripe'});
  return NextResponse.json({received:true,delivered:result.delivered,duplicate:result.duplicate});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Fulfillment failed'},{status:500});}
}
