import { createHash } from 'node:crypto';
import { redis } from './store';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

// Sends one requested follow-up per email address and experiment.
// This is not cold outreach: the validation form requires explicit, recorded consent.
export async function sendOptInFollowup(input: {
  experimentId: string;
  productId: string;
  email: string;
  productTitle: string;
  requestOrigin: string;
}) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.SELLER_LEGAL_NAME || !process.env.SELLER_EMAIL || !process.env.PRIVACY_POLICY_URL) {
    return { sent: false, reason: 'email_not_configured' as const };
  }
  const db = redis();
  const emailHash = createHash('sha256').update(input.email.toLowerCase()).digest('hex').slice(0, 24);
  const key = 'zero:validation:followup:' + input.experimentId + ':' + emailHash;
  const lock = await db.set(key, 'sending', { nx: true, ex: 60 * 60 * 24 * 180 });
  if (lock !== 'OK') return { sent: false, reason: 'already_attempted' as const };

  const baseUrl = (process.env.APP_URL || input.requestOrigin).replace(/\/$/, '');
  const productUrl = baseUrl + '/p/' + encodeURIComponent(input.productId);
  const title = escapeHtml(input.productTitle);
  const html = '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17202a;max-width:620px;margin:auto">' +
    '<h2>Thank you for your feedback</h2>' +
    '<p>You asked to be contacted about this specific product research. We recorded your response and prepared a product preview.</p>' +
    '<p><strong>' + title + '</strong></p>' +
    '<p><a href="' + productUrl + '">View the product preview and optional paid offer</a></p>' +
    '<p>No purchase has been made. You will not receive further automated messages from this research unless you request them.</p>' +
    '<p style="font-size:12px;color:#667085">This is the single follow-up you requested. Sent by ' + escapeHtml(process.env.SELLER_LEGAL_NAME) + '. Contact: ' + escapeHtml(process.env.SELLER_EMAIL) + '. <a href="' + escapeHtml(process.env.PRIVACY_POLICY_URL) + '">Privacy notice</a>.</p></div>'; 
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [input.email],
        subject: 'Your requested product research follow-up',
        html,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Resend HTTP ' + response.status);
    await db.set(key, 'sent', { ex: 60 * 60 * 24 * 180 });
    return { sent: true as const };
  } catch (error) {
    await db.set(key, 'failed: ' + (error instanceof Error ? error.message : 'unknown'), { ex: 60 * 60 * 24 * 180 });
    return { sent: false as const, reason: 'delivery_failed' as const };
  }
}
