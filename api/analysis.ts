import { createHandler } from '../server/endpoint.ts';

export default { fetch: createHandler({ GEMINI_ENABLED: process.env.GEMINI_ENABLED, GEMINI_API_KEY: process.env.GEMINI_API_KEY }, fetch, true) };
