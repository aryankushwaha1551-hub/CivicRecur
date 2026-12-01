import { createHandler } from '../server/endpoint.ts';

const handler = createHandler({
  GEMINI_ENABLED: process.env.GEMINI_ENABLED,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  HYPOTHESIS_OPERATOR_TOKEN: process.env.HYPOTHESIS_OPERATOR_TOKEN
});
export default { fetch: handler };
