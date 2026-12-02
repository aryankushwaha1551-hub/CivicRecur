const productionUrl = 'https://civicrecur.vercel.app/';

export function confirmationRedirect(origin: string) {
  const url = URL.parse(origin);
  return url?.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
    ? url.origin + '/' : productionUrl;
}

export function confirmationReturn(url: URL) {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const errors = [url.searchParams, fragment].flatMap(params => [params.get('error'), params.get('error_code')]);
  if (errors.includes('access_denied') || errors.includes('user_cancelled')) return 'cancelled';
  if (errors.includes('otp_expired')) return 'failed';
  if (errors.some(Boolean)) return 'auth-error';
  if (url.searchParams.has('code')) return 'code';
  if (fragment.get('type') === 'signup' && fragment.has('access_token')) return 'signup';
  return null;
}

export const googleWorkspaceKey = 'civicrecur.google.workspace';
export function initialWorkspace(url: URL): 'landing' | 'citizen' | 'officer' {
  if (!confirmationReturn(url)) return 'landing';
  try { return sessionStorage.getItem(googleWorkspaceKey) === 'officer' ? 'officer' : 'citizen'; }
  catch { return 'citizen'; }
}
