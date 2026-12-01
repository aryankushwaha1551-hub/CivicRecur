import { isObject } from '../src/domain/contracts.ts';
import { redactText } from '../src/ingest/privacy.ts';
import { readBoundedJson } from './json.ts';

const districts = ['Bhopal', 'Indore', 'Sehore'];
const categories = ['water', 'electricity', 'roads', 'sanitation'];
const statuses = ['submitted', 'under_review', 'in_progress', 'resolved'];
const columns = 'reference,district,category,area,description,status,created_at';
const bearer = /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u;

interface Config { url?: string; key?: string }
function reply(status: number, body: unknown) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
function error(status: number, code: string) { return reply(status, { error: code }); }
function choice(value: unknown, choices: string[]): value is string {
  return typeof value === 'string' && choices.includes(value);
}
function cleanText(value: unknown, min: number, max: number) {
  if (typeof value !== 'string' || [...value.trim()].length > max) return null;
  const result = redactText(value);
  return !result.suspicious && [...result.text].length >= min &&
    /\p{L}/u.test(result.text.replaceAll('[redacted]', '')) ? result.text : null;
}

export function createComplaintsHandler(config: Config, transport: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    const { method } = request;
    if (!['GET', 'POST', 'PATCH'].includes(method)) return error(405, 'method');
    const url = new URL(request.url);
    if (method === 'GET' && url.searchParams.get('scope') === 'config') {
      return config.url && config.key?.startsWith('sb_publishable_')
        ? reply(200, { url: config.url, publishableKey: config.key })
        : error(503, 'complaints_unavailable');
    }
    const authorization = request.headers.get('authorization') ?? '';
    if (authorization.length > 4096 || !bearer.test(authorization)) return error(401, 'authentication_required');
    if (!config.url || !config.key) return error(503, 'complaints_unavailable');
    const headers = { apikey: config.key, authorization, 'content-type': 'application/json' };
    const signal = AbortSignal.timeout(7000);
    const upstream = (path: string, init: RequestInit = {}) =>
      transport(new URL(path, config.url), { headers, signal, redirect: 'error', ...init });
    try {
      const session = await upstream('/auth/v1/user');
      if (!session.ok) return session.status === 401 || session.status === 403
        ? error(401, 'authentication_required') : error(503, 'complaints_unavailable');
      const user: unknown = await session.json();
      if (!isObject(user) || typeof user.id !== 'string' || user.is_anonymous === true) return error(401, 'authentication_required');
      const officer = method === 'PATCH' || url.searchParams.get('scope') === 'officer';
      if (officer) {
        if (typeof user.email_confirmed_at !== 'string' || !user.email_confirmed_at) return error(403, 'officer_required');
        const role = await upstream('/rest/v1/civic_officers?select=user_id&limit=1');
        if (!role.ok) return error(503, 'complaints_unavailable');
        const memberships: unknown = await role.json();
        if (!Array.isArray(memberships) || !memberships.some(row => isObject(row) && row.user_id === user.id)) return error(403, 'officer_required');
      }
      const filters = new URLSearchParams({ select: columns });
      let payload: Record<string, string> | undefined;
      if (method === 'GET') {
        filters.set('order', 'created_at.desc,reference.desc');
        filters.set('limit', '50');
        const offset = url.searchParams.get('offset') ?? '0';
        if (!/^\d{1,5}$/u.test(offset)) return error(400, 'invalid_filter');
        filters.set('offset', offset);
        if (!officer) filters.set('citizen_id', 'eq.' + user.id);
        for (const [field, choices] of [['district', districts], ['category', categories], ['status', statuses]] as const) {
          const value = url.searchParams.get(field);
          if (value === null) continue;
          if (!choice(value, choices)) return error(400, 'invalid_filter');
          filters.set(field, 'eq.' + value);
        }
      } else {
        if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return error(415, 'expected_json');
        let input: unknown;
        try { input = await readBoundedJson(request, 8192); }
        catch (cause) { return cause instanceof RangeError ? error(413, 'payload_too_large') : error(400, 'invalid_json'); }
        if (!isObject(input)) return error(400, 'invalid_input');
        if (method === 'POST') {
          const { district, category } = input;
          const area = cleanText(input.area, 2, 100);
          const description = cleanText(input.description, 10, 1000);
          if (Object.keys(input).length !== 4 || !choice(district, districts) || !choice(category, categories) ||
              !area || !description) return error(400, 'invalid_complaint');
          payload = { district, category, area, description };
        } else {
          const { reference, status } = input;
          if (Object.keys(input).length !== 2 || typeof reference !== 'string' ||
              !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(reference) ||
              !choice(status, statuses)) return error(400, 'invalid_status_update');
          filters.set('reference', 'eq.' + reference);
          payload = { status };
        }
      }
      const result = await upstream('/rest/v1/civic_complaints?' + filters, {
        method, headers: { ...headers, Prefer: 'return=representation' }, body: payload && JSON.stringify(payload)
      });
      if (!result.ok) {
        if (result.status === 429) return error(429, 'submission_limit');
        if (result.status === 409) return error(409, 'invalid_transition');
        if (result.status === 401 || result.status === 403) return error(result.status, 'access_denied');
        return error(503, 'complaints_unavailable');
      }
      const rows: unknown = await result.json();
      if (!Array.isArray(rows)) return error(503, 'complaints_unavailable');
      if (method === 'GET') return reply(200, { complaints: rows });
      if (!rows[0]) return error(method === 'PATCH' ? 404 : 503, method === 'PATCH' ? 'complaint_not_found' : 'complaints_unavailable');
      return reply(method === 'POST' ? 201 : 200, { complaint: rows[0] });
    } catch { return error(503, 'complaints_unavailable'); }
  };
}
