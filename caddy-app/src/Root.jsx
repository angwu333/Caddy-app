// src/Root.jsx
// Decides whether to show the auth screen or the caddy app.

import { useAuth } from './AuthContext';
import AuthScreen from './AuthScreen';
import App from './App';

export default function Root() {
  const { user, subStatus, loading } = useAuth();

  // Show loading spinner while checking auth/subscription
  if (loading) {
    return (
      <div style={{
        background:'#070d07', minHeight:'100vh',
        display:'flex', alignItems:'center', justifyContent:'center',
        color:'#407a43', fontSize:14, letterSpacing:'0.05em'
      }}>
        Loading...
      </div>
    );
  }

  // Not logged in, or no active subscription → show auth/subscribe screen
  if (!user || subStatus !== 'active') {
    return <AuthScreen />;
  }

  // Logged in with active subscription → show the caddy app
  return <App />;
}
