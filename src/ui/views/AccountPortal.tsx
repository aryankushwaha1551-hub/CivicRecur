import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { confirmationRedirect, confirmationReturn, googleWorkspaceKey } from '../authRedirect.ts';
import { PolicyLinks } from './PoliciesView.tsx';

let authClient: Promise<SupabaseClient> | undefined;
function getAuthClient() {
  authClient ??= fetch('/api/complaints?scope=config').then(async response => {
    if (!response.ok) throw new Error('Authentication is unavailable.');
    const { url, publishableKey } = await response.json();
    if (typeof url !== 'string' || typeof publishableKey !== 'string' || !publishableKey.startsWith('sb_publishable_')) {
      throw new Error('Invalid authentication configuration.');
    }
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(url, publishableKey, { auth: {
      flowType: confirmationReturn(new URL(location.href)) === 'signup' ? 'implicit' : 'pkce'
    } });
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
  const [callback] = useState(() => confirmationReturn(new URL(window.location.href)));
  const [message, setMessage] = useState(callback === 'failed'
    ? 'This confirmation link is invalid or expired. Request a new confirmation email.'
    : callback === 'cancelled' ? 'Sign-in was cancelled. You can try again.'
    : callback === 'auth-error' ? 'Sign-in could not be completed. Please try again.' : '');
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let failed = callback === 'failed' || callback === 'cancelled' || callback === 'auth-error';
    if (failed) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (callback) {
      try { sessionStorage.removeItem(googleWorkspaceKey); } catch { /* Storage can be disabled. */ }
    }
    void getAuthClient().then(async auth => {
      const { error } = await auth.auth.initialize();
      if (cancelled) return;
      if (callback === 'code' && (error || new URL(location.href).searchParams.has('code'))) {
        failed = true;
        history.replaceState(null, '', location.pathname);
        setMessage('This sign-in link could not be verified. Start sign-in again in this browser.');
      }
      const { data: { subscription } } = auth.auth.onAuthStateChange((event, activeSession) => {
        if (event === 'SIGNED_IN') failed = false;
        setSession(failed ? null : activeSession);
      });
      unsubscribe = () => subscription.unsubscribe();
      setClient(auth);
    }).catch(() => { if (!cancelled) setMessage('Authentication is unavailable. Return and try again.'); });
    return () => { cancelled = true; unsubscribe?.(); };
  }, [callback]);

  async function googleSignIn() {
    if (!client || busy) return;
    const redirectTo = confirmationRedirect(location.origin);
    if (new URL(redirectTo).origin !== location.origin) {
      location.assign(redirectTo);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      sessionStorage.setItem(googleWorkspaceKey, officer ? 'officer' : 'citizen');
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google', options: { redirectTo, scopes: 'openid email profile' }
      });
      if (error) throw error;
    } catch {
      setMessage('Google sign-in could not start. Enable browser storage and try again.');
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const data = new FormData(event.currentTarget);
    const credentials = { email: String(data.get('email')).trim(), password: String(data.get('password')) };
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'resend';
    if (resend && !event.currentTarget.querySelector<HTMLInputElement>('input[name="email"]')?.reportValidity()) return;
    setBusy(true);
    setMessage('');
    try {
      if (resend) {
        const { error } = await client.auth.resend({
          type: 'signup', email: credentials.email,
          options: { emailRedirectTo: confirmationRedirect(window.location.origin) }
        });
        setMessage(error ? 'Confirmation could not be resent. Check the address or try later.'
          : 'If this address needs confirmation, check your inbox for a new link.');
      } else if (register) {
        const { error } = await client.auth.signUp({
          ...credentials, options: { emailRedirectTo: confirmationRedirect(window.location.origin) }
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

  if (signingOut) return <p role="status">Signing out…</p>;
  if (session && client) return <>
    {message && <p role="status">{message}</p>}
    {children(session, () => {
      setSigningOut(true);
      void client.auth.signOut({ scope: 'local' }).then(({ error }) => {
        if (error) { setMessage('Sign-out failed. Try again.'); return; }
        setSession(null);
        onBack();
      }).catch(() => setMessage('Sign-out failed. Try again.')).finally(() => setSigningOut(false));
    })}
  </>;
  return <main className="card stack" style={{ maxWidth: 480, margin: '3rem auto' }}>
    <button type="button" className="btn" onClick={onBack}>Back</button>
    <h1 className="page-title">{register ? 'Create citizen account' : officer ? 'Officer sign in' : 'Citizen sign in'}</h1>
    <button type="button" className="btn" disabled={!client || busy} onClick={() => void googleSignIn()}>
      Continue with Google
    </button>
    <form onSubmit={submit} className="stack">
      <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
      <label className="field">Password<input className="input" type="password" name="password"
        autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
      <button className="btn btn-primary" disabled={!client || busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      {!officer && <button className="btn" type="submit" value="resend" formNoValidate disabled={!client || busy}>
        Resend confirmation email
      </button>}
    </form>
    <p role="status">{message || (!client ? 'Checking authentication…' : '')}</p>
    {!officer && <button className="btn" onClick={() => { setRegister(value => !value); setMessage(''); }}>
      {register ? 'Use an existing account' : 'Create a citizen account'}
    </button>}
    <button className="btn" onClick={onDemo}>
      {officer ? 'Open public synthetic demo' : 'Explore Citizen Demo'}
    </button>
    <PolicyLinks />
  </main>;
}
