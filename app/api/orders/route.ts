import {NextRequest,NextResponse} from 'next/server';
import {isAuthorized} from '@/lib/auth';
import {redis} from '@/lib/store';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 if(!isAuthorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{const db=redis(),ids=await db.lrange<string>('zero:orders',0,49),orders=await Promise.all(ids.map(id=>db.get('zero:order:'+id)));return NextResponse.json({orders:orders.filter(Boolean)});}
 catch{return NextResponse.json({error:'Order storage unavailable'},{status:503});}
}
