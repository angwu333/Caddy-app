// api/webhook.js
// Stripe sends events here when subscriptions are created, renewed, or cancelled.
// This is what keeps your Supabase database in sync with payment status.

import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// Vercel config: disable body parsing so we get the raw body for Stripe signature verification
export const config = { api: { bodyParser: false } };

async function getRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const rawBody = await getRawBody(req);
  const sig = req.headers['stripe-signature'];

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature failed:', err.message);
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  const upsertSubscriber = async (stripeCustomerId, status, periodEnd, userId = null) => {
    // If we have a userId from metadata, use it; otherwise look up by stripe customer id
    let uid = userId;
    if (!uid) {
      const { data } = await supabase
        .from('subscribers')
        .select('user_id')
        .eq('stripe_customer_id', stripeCustomerId)
        .single();
      uid = data?.user_id;
    }
    if (!uid) return;

    await supabase.from('subscribers').upsert({
      user_id: uid,
      stripe_customer_id: stripeCustomerId,
      status,
      period_end: new Date(periodEnd * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
  };

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const sub = await stripe.subscriptions.retrieve(session.subscription);
      await upsertSubscriber(
        session.customer,
        'active',
        sub.current_period_end,
        session.metadata?.userId
      );
      break;
    }
    case 'invoice.paid': {
      const invoice = event.data.object;
      const sub = await stripe.subscriptions.retrieve(invoice.subscription);
      await upsertSubscriber(invoice.customer, 'active', sub.current_period_end);
      break;
    }
    case 'customer.subscription.deleted':
    case 'invoice.payment_failed': {
      const obj = event.data.object;
      const customerId = obj.customer;
      await supabase
        .from('subscribers')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('stripe_customer_id', customerId);
      break;
    }
  }

  return res.status(200).json({ received: true });
}
