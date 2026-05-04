// api/checkout.js
// Creates a Stripe Checkout session for the subscription.

import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { email, userId } = req.body;
  if (!email || !userId) return res.status(400).json({ error: 'email and userId required' });

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      customer_email: email,
      line_items: [{
        price: process.env.STRIPE_PRICE_ID,
        quantity: 1,
      }],
      metadata: { userId },
      success_url: `${req.headers.origin}/app?subscribed=true`,
      cancel_url:  `${req.headers.origin}/subscribe?cancelled=true`,
    });

    return res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe error:', err);
    return res.status(500).json({ error: 'Could not create checkout session' });
  }
}
