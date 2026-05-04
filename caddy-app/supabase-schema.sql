-- Run this once in your Supabase SQL Editor
-- Dashboard → SQL Editor → New query → paste this → Run

CREATE TABLE IF NOT EXISTS public.subscribers (
  user_id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  status            TEXT NOT NULL DEFAULT 'none',  -- 'active' | 'cancelled' | 'none'
  period_end        TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (users can only read their own row)
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own subscription"
  ON public.subscribers FOR SELECT
  USING (auth.uid() = user_id);

-- Service role (used by your backend) can do everything
-- This is handled automatically by the service role key
