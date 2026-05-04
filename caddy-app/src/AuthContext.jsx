// src/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]           = useState(null);
  const [session, setSession]     = useState(null);
  const [subStatus, setSubStatus] = useState(null); // 'active' | 'none' | 'loading'
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) checkSub(session.user.id);
      else { setSubStatus('none'); setLoading(false); }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) checkSub(session.user.id);
      else setSubStatus('none');
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const checkSub = async (userId) => {
    setSubStatus('loading');
    const { data } = await supabase
      .from('subscribers')
      .select('status, period_end')
      .eq('user_id', userId)
      .single();
    const active = data?.status === 'active' && new Date(data.period_end) > new Date();
    setSubStatus(active ? 'active' : 'none');
    setLoading(false);
  };

  const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });
  const signUp = (email, password) => supabase.auth.signUp({ email, password });
  const signOut = () => supabase.auth.signOut();

  // Convenience: makes an authenticated call to /api/analyze
  const analyzeImage = async (imageBase64, prompt, maxTokens = 500) => {
    if (!session) throw new Error('Not authenticated');
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ imageBase64, prompt, maxTokens }),
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.error), { code: data.code });
    return data.result;
  };

  const startCheckout = async () => {
    if (!user) throw new Error('Must be logged in to subscribe');
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, userId: user.id }),
    });
    const { url } = await res.json();
    window.location.href = url;
  };

  return (
    <AuthContext.Provider value={{
      user, session, subStatus, loading,
      signIn, signUp, signOut,
      analyzeImage, startCheckout,
      supabase,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
