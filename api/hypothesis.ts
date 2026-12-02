import { createHandler } from '../server/endpoint.ts';
import { createAnalysisLimit } from '../server/analysis-limit.ts';

const handler = createHandler({
  GEMINI_ENABLED: process.env.GEMINI_ENABLED,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  HYPOTHESIS_OPERATOR_TOKEN: process.env.HYPOTHESIS_OPERATOR_TOKEN
}, fetch, false, createAnalysisLimit(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, 'operator'));
export default { fetch: handler };
