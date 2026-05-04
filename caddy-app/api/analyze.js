// api/analyze.js
// Vercel serverless function — proxies Anthropic Vision API
// The ANTHROPIC_API_KEY lives here on the server, never in the browser.

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // ── 1. Verify the user has an active subscription ──────────────────────────
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No auth token' });
  }
  const token = authHeader.split(' ')[1];

  // Verify the Supabase JWT
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return res.status(401).json({ error: 'Invalid session' });
  }

  // Check subscription status in our subscribers table
  const { data: sub } = await supabase
    .from('subscribers')
    .select('status, period_end')
    .eq('user_id', user.id)
    .single();

  if (!sub || sub.status !== 'active' || new Date(sub.period_end) < new Date()) {
    return res.status(403).json({ error: 'No active subscription', code: 'SUBSCRIPTION_REQUIRED' });
  }

  // ── 2. Forward request to Anthropic ────────────────────────────────────────
  const { imageBase64, prompt, maxTokens = 500 } = req.body;

  if (!imageBase64 || !prompt) {
    return res.status(400).json({ error: 'imageBase64 and prompt are required' });
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: maxTokens,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 } },
            { type: 'text', text: prompt }
          ]
        }]
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Anthropic error:', data);
      return res.status(502).json({ error: 'AI service error' });
    }

    return res.status(200).json({ result: data.content?.[0]?.text ?? '' });

  } catch (err) {
    console.error('Proxy error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
