import { createComplaintsHandler } from '../server/complaints.ts';

export default { fetch: createComplaintsHandler({
  url: process.env.SUPABASE_URL,
  key: process.env.SUPABASE_PUBLISHABLE_KEY
}) };
