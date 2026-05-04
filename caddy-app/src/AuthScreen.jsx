// src/AuthScreen.jsx
import { useState } from 'react';
import { useAuth } from './AuthContext';

const B='#070d07',S='#0d170d',C='#152015',D='#263826';
const A='#00e676',A2='#69ff94',TX='#f0fff4',M='#81c784',G='#407a43',ER='#ff5252';

export default function AuthScreen() {
  const { signIn, signUp, startCheckout, user, subStatus } = useAuth();
  const [mode, setMode]       = useState('login');   // 'login' | 'signup'
  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [success, setSuccess] = useState(null);

  const inp = { width:'100%', padding:'11px 14px', borderRadius:9, border:`1px solid ${D}`,
    background:S, color:TX, fontSize:15, outline:'none' };
  const btn = (col='#031a06', bg=A) => ({
    width:'100%', padding:'13px', borderRadius:10, background:bg, border:`1px solid ${bg===S?D:'transparent'}`,
    color:col, fontSize:15, fontWeight:600, cursor:loading?'not-allowed':'pointer', opacity:loading?0.7:1
  });

  const handleAuth = async () => {
    setLoading(true); setError(null);
    try {
      const fn = mode === 'login' ? signIn : signUp;
      const { error } = await fn(email, password);
      if (error) throw error;
      if (mode === 'signup') setSuccess('Account created! Check your email to confirm, then log in.');
    } catch(e) { setError(e.message); }
    setLoading(false);
  };

  // If logged in but no subscription
  if (user && subStatus === 'none') {
    return (
      <div style={{background:B,minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
        <div style={{background:C,border:`1px solid ${D}`,borderRadius:20,padding:32,maxWidth:380,width:'100%',textAlign:'center'}}>
          <div style={{fontSize:32,marginBottom:8}}>⛳</div>
          <div style={{fontSize:22,fontWeight:600,color:A2,marginBottom:8}}>Start your subscription</div>
          <div style={{fontSize:14,color:M,marginBottom:28,lineHeight:1.6}}>
            Get full access to Caddy — live weather, AI green reading, elevation meter, and GPS yardage.
          </div>
          <div style={{background:S,borderRadius:12,padding:20,marginBottom:24,textAlign:'left'}}>
            {['AI green reading & break analysis','Camera elevation meter','GPS distance to nearest green','Live wind & weather adjustments','Club recommendations with every variable factored in'].map((f,i)=>(
              <div key={i} style={{display:'flex',gap:10,fontSize:13,color:TX,marginBottom:i<4?10:0}}>
                <span style={{color:A}}>✓</span>{f}
              </div>
            ))}
          </div>
          <button onClick={startCheckout} style={btn()}>Subscribe — $9.99/month</button>
          <button onClick={() => { const { signOut: so } = useAuth(); so(); }}
            style={{marginTop:12,background:'transparent',border:'none',color:G,fontSize:13,cursor:'pointer',width:'100%'}}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{background:B,minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
      <div style={{background:C,border:`1px solid ${D}`,borderRadius:20,padding:32,maxWidth:380,width:'100%'}}>

        <div style={{textAlign:'center',marginBottom:28}}>
          <div style={{fontSize:32,marginBottom:8}}>⛳</div>
          <div style={{fontSize:24,fontWeight:600,color:A2,letterSpacing:'-0.02em'}}>Caddy</div>
          <div style={{fontSize:12,color:G,marginTop:4,letterSpacing:'0.07em',textTransform:'uppercase'}}>AI Golf Assistant</div>
        </div>

        <div style={{display:'flex',gap:6,marginBottom:24,background:S,borderRadius:10,padding:4}}>
          {['login','signup'].map(m=>(
            <button key={m} onClick={()=>{setMode(m);setError(null);setSuccess(null);}} style={{
              flex:1,padding:'9px',borderRadius:8,border:'none',
              background:mode===m?C:'transparent',color:mode===m?A2:G,cursor:'pointer',fontSize:13,fontWeight:mode===m?500:400
            }}>{m==='login'?'Log in':'Sign up'}</button>
          ))}
        </div>

        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} style={inp}/>
          <input type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)}
            onKeyDown={e=>e.key==='Enter'&&handleAuth()} style={inp}/>

          {error   && <div style={{fontSize:13,color:ER,padding:'8px 12px',background:ER+'15',borderRadius:7}}>{error}</div>}
          {success && <div style={{fontSize:13,color:A, padding:'8px 12px',background:A +'15',borderRadius:7}}>{success}</div>}

          <button onClick={handleAuth} style={btn()} disabled={loading}>
            {loading ? 'Please wait...' : mode==='login' ? 'Log in' : 'Create account'}
          </button>
        </div>

        <div style={{marginTop:20,textAlign:'center',fontSize:12,color:G}}>
          {mode==='signup'
            ? 'After signing up, you\'ll be taken to subscribe.'
            : 'Don\'t have an account? '}
          {mode==='login' && <span style={{color:A2,cursor:'pointer'}} onClick={()=>setMode('signup')}>Sign up</span>}
        </div>
      </div>
    </div>
  );
}
