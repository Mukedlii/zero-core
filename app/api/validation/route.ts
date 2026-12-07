import {NextRequest,NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {isAuthorized} from '@/lib/auth';
import {redis} from '@/lib/store';
import {getProduct} from '@/lib/products';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 if(!isAuthorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 const db=redis(),ids=await db.lrange<string>('zero:validation:list',0,49);
 const experiments=await Promise.all(ids.map(async id=>{const x=await db.get<Record<string,unknown>>('zero:validation:'+id);const leads=await db.llen('zero:validation:leads:'+id);return x?{...x,leadCount:leads}:null;}));
 return NextResponse.json({experiments:experiments.filter(Boolean)});
}
export async function POST(request:NextRequest){
 if(!isAuthorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 let body:{productId?:string}={};try{body=await request.json();}catch{return NextResponse.json({error:'Invalid JSON'},{status:400});}
 if(!body.productId||!/^[a-f0-9]{32}$/.test(body.productId))return NextResponse.json({error:'Valid productId required'},{status:400});
 const product=await getProduct(body.productId);if(!product)return NextResponse.json({error:'Product not found'},{status:404});
 const id=randomUUID().replace(/-/g,'');
 const experiment={id,productId:product.id,title:product.title,description:product.description,targetBuyer:product.targetBuyer,priceUsd:product.priceUsd,priceEur:product.priceEur,status:'collecting_interest',createdAt:new Date().toISOString(),validationNote:'Interest is not proof of willingness to pay. Count paid pilots separately after a real payment.'};
 const db=redis();await db.set('zero:validation:'+id,JSON.stringify(experiment),{ex:60*60*24*180});await db.lpush('zero:validation:list',id);await db.ltrim('zero:validation:list',0,49);
 return NextResponse.json({ok:true,experiment,url:'/validate/'+id});
}
