import { createHash, timingSafeEqual } from 'node:crypto';
import { analyzeDataset } from '../src/analysis/analyze.ts';
import { loadDemo, DEMO_VERSION } from '../src/data/demo.ts';
import { isObject } from '../src/domain/contracts.ts';
import { evidencePacket } from '../src/domain/hypotheses.ts';
import { generateHypothesis } from './gemini.ts';
import { readBoundedJson } from './json.ts';
import type { AnalysisLimit } from './analysis-limit.ts';

export interface ServerConfig { GEMINI_ENABLED?: string; GEMINI_API_KEY?: string; HYPOTHESIS_OPERATOR_TOKEN?: string }
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: {
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(status === 405 ? { Allow: 'POST' } : {})
  } });
}
const hash = (s: string) => createHash('sha256').update(s).digest();
export function createHandler(config: ServerConfig, transport: typeof fetch = fetch, browser = false, limit?: AnalysisLimit) {
  const cache = new Map<string, unknown>();
  let availableAfter = 0;
  let active = false;
  let demoAnalysis: ReturnType<typeof analyzeDataset> | undefined;
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    if (browser) {
      if (config.GEMINI_ENABLED !== 'true') return json({ error: 'disabled' }, 503);
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) return json({ error: 'origin' }, 403);
    } else {
    if (request.headers.has('origin')) return json({ error: 'operator-client-required' }, 403);
    const token = config.HYPOTHESIS_OPERATOR_TOKEN;
    if (config.GEMINI_ENABLED !== 'true' || !token || token.length < 32 || token === config.GEMINI_API_KEY) return json({ error: 'disabled' }, 503);
    if (!timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash('Bearer ' + token))) return json({ error: 'unauthorized' }, 401);
    }
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return json({ error: 'content-type' }, 415);
    let body: unknown;
    try { body = await readBoundedJson(request, 2048); }
    catch (error) { return error instanceof RangeError ? json({ error: 'size' }, 413) : json({ error: 'invalid-json' }, 400); }
    if (!isObject(body) || Object.keys(body).length !== 2 || typeof body.clusterId !== 'string' ||
        typeof body.datasetVersion !== 'string') return json({ error: 'invalid-input' }, 400);
    if (body.datasetVersion !== DEMO_VERSION) return json({ error: 'unknown-dataset' }, 404);
    demoAnalysis ??= analyzeDataset(loadDemo());
    const packet = evidencePacket(demoAnalysis, body.clusterId);
    if (!packet) return json({ error: 'unknown-cluster' }, 404);
    const finding = demoAnalysis.clusters.find(c => c.id === body.clusterId)!.finding;
    const fallback = (reason: string) => json({ mode: 'rule-based', reason, finding });
    if (!config.GEMINI_API_KEY) return fallback('missing-key');
    if (browser && cache.has(body.clusterId)) return json(cache.get(body.clusterId));
    if (browser || limit) {
      const admission = await limit?.(request);
      if (admission !== 'allowed') return fallback(admission ?? 'limiter-unavailable');
    } else {
      if (active || Date.now() < availableAfter) return fallback('busy');
      active = true;
      availableAfter = Date.now() + 6000;
    }
    try {
      const result = await generateHypothesis(packet, config.GEMINI_API_KEY, transport);
      if ('reason' in result) return fallback(result.reason);
      const response = { mode: 'pending-human', candidate: result.candidate, evidence: packet.evidence };
      if (browser) cache.set(body.clusterId, response);
      return json(response);
    } catch { return fallback('provider-unavailable'); }
    finally { active = false; }
  };
}
