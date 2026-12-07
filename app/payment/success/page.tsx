import Link from 'next/link';
import { redis } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function PaymentSuccessPage({ searchParams }: { searchParams: Promise<{ order_id?: string }> }) {
  const { order_id: orderId } = await searchParams;
  let status = 'pending';
  if (orderId && /^[0-9a-f-]{36}$/i.test(orderId)) {
    const order = await redis().get<Record<string, unknown>>('zero:order:' + orderId).catch(() => null);
    if (order) status = String(order.deliveryStatus ?? 'pending');
  }
  const delivered = status === 'sent';
  const failed = status === 'delivery_failed';
  const paymentFailed = ['failed', 'expired', 'refunded'].includes(status);
  return <main style={{maxWidth:640,margin:'12vh auto',padding:28,fontFamily:'Arial,sans-serif',lineHeight:1.7,color:'#e9eef5',background:'#0b1118',border:'1px solid #263747',borderRadius:16}}>
    <p style={{color:'#7ce6d0',fontWeight:700}}>ZERO CORE · PAYMENT STATUS</p>
    <h1>{delivered ? 'Payment confirmed — product delivered' : failed ? 'Payment confirmed — delivery needs retry' : paymentFailed ? 'Payment was not completed' : 'Payment return received'}</h1>
    {delivered
      ? <p>Your payment was verified and the digital product was sent to the email address used at checkout. Check your inbox and spam folder.</p>
      : failed
        ? <p>Your payment was verified, but the delivery email failed. The order is recorded and can be retried by the operator. Do not pay again.</p>
        : paymentFailed ? <p>Provider status: {status}. No digital delivery was started for this order. Contact support if funds were deducted.</p> : <p>We are waiting for the payment provider&apos;s verified confirmation. Digital delivery starts only after that confirmation. Do not pay again while this order is pending. Refresh this page in a moment to check the latest status.</p>}
    {orderId ? <p style={{fontSize:13,color:'#9aa9b8'}}>Order reference: {orderId}</p> : null}
    <p><Link href="/" style={{color:'#7ce6d0'}}>Return to ZERO CORE</Link></p>
  </main>;
}
