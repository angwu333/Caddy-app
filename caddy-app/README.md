# Caddy — AI Golf Assistant
## Deployment Guide

This is a complete, publicly deployable web app. Users sign up, subscribe via Stripe,
and get access to the full AI caddy experience. Your Anthropic API key lives only on
the server — users never see it.

---

## What you need (all free to start)

| Service | What it does | Cost |
|---|---|---|
| [Vercel](https://vercel.com) | Hosts the app + backend | Free tier |
| [Supabase](https://supabase.com) | User accounts + subscription tracking | Free tier |
| [Stripe](https://stripe.com) | Payments + subscriptions | 2.9% + 30¢ per transaction |
| [Anthropic](https://console.anthropic.com) | AI analysis (green reading, elevation) | Pay per use ~$0.003/analysis |

---

## Step 1 — Set up Supabase (10 min)

1. Go to [supabase.com](https://supabase.com) → New project
2. Once created, go to **SQL Editor** → paste the contents of `supabase-schema.sql` → Run
3. Go to **Settings → API** and copy:
   - `Project URL` → this is your `SUPABASE_URL`
   - `anon` key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (keep this secret!)
4. Go to **Authentication → Settings** → enable Email auth

---

## Step 2 — Set up Stripe (15 min)

1. Go to [stripe.com](https://stripe.com) → create account
2. Go to **Products** → Add product → "Caddy Monthly" → $9.99/month recurring
3. Copy the **Price ID** (looks like `price_xxx`) → this is your `STRIPE_PRICE_ID`
4. Go to **Developers → API Keys** → copy your **Secret key** → `STRIPE_SECRET_KEY`
   and **Publishable key** → `VITE_STRIPE_PUBLISHABLE_KEY`
5. Go to **Developers → Webhooks** → Add endpoint:
   - URL: `https://your-app.vercel.app/api/webhook` (fill in after deploying)
   - Events to listen for: `checkout.session.completed`, `invoice.paid`,
     `customer.subscription.deleted`, `invoice.payment_failed`
   - Copy the **Signing secret** → `STRIPE_WEBHOOK_SECRET`

---

## Step 3 — Get your Anthropic API key (5 min)

1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Create an API key → `ANTHROPIC_API_KEY`
3. Add a payment method and set a spending limit (suggested: $20/month to start)

---

## Step 4 — Deploy to Vercel (10 min)

1. Push this folder to a GitHub repository
2. Go to [vercel.com](https://vercel.com) → New Project → Import your GitHub repo
3. Go to **Settings → Environment Variables** and add all keys from `.env.example`:

```
ANTHROPIC_API_KEY          = sk-ant-...
STRIPE_SECRET_KEY          = sk_live_...
STRIPE_WEBHOOK_SECRET      = whsec_...
STRIPE_PRICE_ID            = price_...
SUPABASE_URL               = https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY  = eyJ...
VITE_SUPABASE_URL          = https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY     = eyJ...
VITE_STRIPE_PUBLISHABLE_KEY = pk_live_...
```

4. Click **Deploy**
5. Once deployed, copy your Vercel URL and go back to Stripe to update the webhook URL

---

## Step 5 — Test the full flow

1. Open your Vercel URL
2. Sign up with an email
3. Click Subscribe → complete a Stripe test payment (use card `4242 4242 4242 4242`)
4. You should land on the app with full access

---

## Pricing suggestion

At $9.99/month:
- Stripe takes ~$0.59/subscriber/month
- Anthropic costs ~$0.003 per camera analysis (even 100 analyses/month = $0.30)
- Vercel free tier handles up to 100GB bandwidth/month
- Supabase free tier handles up to 50,000 monthly active users

**You keep ~$9.10 per subscriber per month.**

---

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your keys
npm run dev
```

The app runs on `http://localhost:5173`. API routes are proxied via Vite to Vercel dev server.
For full local API testing: `npm install -g vercel && vercel dev`

---

## File structure

```
caddy-app/
├── index.html              # App entry point
├── package.json
├── vite.config.js
├── vercel.json             # Routing config
├── .env.example            # Copy to .env.local and fill in
├── supabase-schema.sql     # Run once in Supabase SQL Editor
├── src/
│   ├── main.jsx            # React entry
│   ├── Root.jsx            # Auth gate
│   ├── AuthContext.jsx     # Supabase auth + subscription check
│   ├── AuthScreen.jsx      # Login / signup / subscribe UI
│   └── App.jsx             # The caddy app
└── api/
    ├── analyze.js          # Anthropic proxy (subscription-gated)
    ├── checkout.js         # Stripe checkout session
    └── webhook.js          # Stripe webhook → Supabase sync
```
