import { createHandler } from '../server/endpoint.ts';
import { createAnalysisLimit } from '../server/analysis-limit.ts';

const limit = createAnalysisLimit(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, 'vercel');
export default { fetch: createHandler({ GEMINI_ENABLED: process.env.GEMINI_ENABLED, GEMINI_API_KEY: process.env.GEMINI_API_KEY }, fetch, true, limit) };
