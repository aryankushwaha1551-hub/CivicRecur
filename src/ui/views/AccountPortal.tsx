import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

let authClient: Promise<SupabaseClient> | undefined;
function getAuthClient() {
  authClient ??= fetch('/api/complaints?scope=config').then(async response => {
    if (!response.ok) throw new Error('Authentication is unavailable.');
    const { url, publishableKey } = await response.json();
    if (typeof url !== 'string' || typeof publishableKey !== 'string' || !publishableKey.startsWith('sb_publishable_')) {
      throw new Error('Invalid authentication configuration.');
    }
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(url, publishableKey);
  }).catch(error => { authClient = undefined; throw error; });
  return authClient;
}

export function AccountPortal({ officer, onBack, onDemo, children }: {
  officer: boolean;
  onBack: () => void;
  onDemo: () => void;
  children: (session: Session, signOut: () => void) => ReactNode;
}) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void getAuthClient().then(auth => {
      if (cancelled) return;
      const { data: { subscription } } = auth.auth.onAuthStateChange((_event, activeSession) => setSession(activeSession));
      unsubscribe = () => subscription.unsubscribe();
      setClient(auth);
    }).catch(() => { if (!cancelled) setMessage('Authentication is unavailable. Return and try again.'); });
    return () => { cancelled = true; unsubscribe?.(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const data = new FormData(event.currentTarget);
    const credentials = { email: String(data.get('email')).trim(), password: String(data.get('password')) };
    setBusy(true);
    setMessage('');
    try {
      if (register) {
        const { error } = await client.auth.signUp({
          ...credentials, options: { emailRedirectTo: window.location.origin + '/' }
        });
        setMessage(error ? 'Signup could not be completed. Check the address or try later.'
          : 'Check your inbox for a confirmation link, then sign in.');
      } else {
        const { error } = await client.auth.signInWithPassword(credentials);
        if (error) setMessage('Sign-in failed. Check your email, password and confirmation.');
      }
    } catch { setMessage('Authentication is unavailable. Try again.'); }
    finally { setBusy(false); }
  }

  if (session && client) return <>
    {message && <p role="status">{message}</p>}
    {children(session, () => {
      void client.auth.signOut({ scope: 'local' }).then(({ error }) => {
        if (error) { setMessage('Sign-out failed. Try again.'); return; }
        setSession(null);
        onBack();
      }).catch(() => setMessage('Sign-out failed. Try again.'));
    })}
  </>;
  return <main className="card stack" style={{ maxWidth: 480, margin: '3rem auto' }}>
    <button type="button" className="btn" onClick={onBack}>Back</button>
    <h1 className="page-title">{register ? 'Create citizen account' : officer ? 'Officer sign in' : 'Citizen sign in'}</h1>
    <form onSubmit={submit} className="stack">
      <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
      <label className="field">Password<input className="input" type="password" name="password"
        autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
      <button className="btn btn-primary" disabled={!client || busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form>
    <p role="status">{message || (!client ? 'Checking authentication…' : '')}</p>
    {!officer && <button className="btn" onClick={() => { setRegister(value => !value); setMessage(''); }}>
      {register ? 'Use an existing account' : 'Create a citizen account'}
    </button>}
    <button className="btn" onClick={onDemo}>Open public synthetic demo</button>
  </main>;
}
