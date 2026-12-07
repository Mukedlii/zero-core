import {NextRequest,NextResponse} from 'next/server';
import {isAuthorized} from '@/lib/auth';
import {redis} from '@/lib/store';
import {deliverDigitalProduct} from '@/lib/fulfillment';
export const runtime='nodejs';
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!isAuthorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid order ID'},{status:400});
 const db=redis(),order=await db.get<Record<string,unknown>>('zero:order:'+id);
 if(!order||order.provider!=='revolut_transfer')return NextResponse.json({error:'Revolut transfer order not found'},{status:404});
 if(order.deliveryStatus==='sent')return NextResponse.json({ok:true,duplicate:true});
 if(order.deliveryStatus!=='awaiting_transfer'&&order.deliveryStatus!=='delivery_failed')return NextResponse.json({error:'Order is not awaiting transfer confirmation'},{status:409});
 try{
  const result=await deliverDigitalProduct({orderId:id,productId:String(order.productId??''),email:String(order.email??''),amount:Number(order.amount),currency:String(order.currency),provider:'revolut_transfer'});
  return NextResponse.json({ok:true,...result});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Delivery failed'},{status:500});}
}
