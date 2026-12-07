import {NextRequest,NextResponse} from 'next/server';
import {isAuthorized} from '@/lib/auth';
import {redis} from '@/lib/store';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 if(!isAuthorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{const db=redis(),ids=await db.lrange<string>('zero:orders',0,49),orders=await Promise.all(ids.map(id=>db.get<Record<string,unknown>>('zero:order:'+id)));const safeOrders=orders.filter((order):order is Record<string,unknown>=>Boolean(order)).map(order=>{const safeOrder={...order};delete safeOrder.deliveryContent;return safeOrder;});return NextResponse.json({orders:safeOrders});}
 catch{return NextResponse.json({error:'Order storage unavailable'},{status:503});}
}
