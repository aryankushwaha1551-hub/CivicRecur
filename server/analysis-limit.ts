import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { readBoundedJson } from './json.ts';

export type AnalysisLimit = (request: Request) => Promise<'allowed' | 'rate-limited' | 'limiter-unavailable'>;

export function createAnalysisLimit(url: string | undefined, key: string | undefined,
  source: 'vercel' | 'local' | 'operator', transport = fetch): AnalysisLimit {
  return async request => {
    const endpoint = url && URL.parse(url);
    if (!key?.startsWith('sb_secret_') || !endpoint || endpoint.protocol !== 'https:' ||
        !/^[a-z0-9]+\.supabase\.co$/u.test(endpoint.hostname) || endpoint.origin !== endpoint.href.replace(/\/$/u, '')) {
      return 'limiter-unavailable';
    }
    const ip = source === 'vercel' ? request.headers.get('x-forwarded-for') ?? '' : source;
    if (source === 'vercel' && !isIP(ip)) return 'limiter-unavailable';
    const client = createHmac('sha256', key).update(ip).digest('hex');
    try {
      const response = await transport(new URL('/rest/v1/rpc/civic_reserve_generation', endpoint), {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: key },
        body: JSON.stringify({ client_digest: client }),
        redirect: 'error',
        signal: AbortSignal.timeout(2000)
      });
      if (response.ok) {
        const allowed = await readBoundedJson(response, 1024);
        if (allowed === true) return 'allowed';
        if (allowed === false) return 'rate-limited';
      }
    } catch {
      return 'limiter-unavailable';
    }
    return 'limiter-unavailable';
  };
}
