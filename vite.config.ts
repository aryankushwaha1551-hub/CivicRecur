import { defineConfig, loadEnv, type ViteDevServer } from 'vite';
import { createHandler } from './server/endpoint.ts';
import { createComplaintsHandler } from './server/complaints.ts';
import { createAnalysisLimit } from './server/analysis-limit.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['GEMINI_', 'SUPABASE_']);
  const limit = createAnalysisLimit(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, 'local');
  const handle = createHandler({ GEMINI_ENABLED: env.GEMINI_ENABLED, GEMINI_API_KEY: env.GEMINI_API_KEY }, fetch, true, limit);
  const complaints = createComplaintsHandler({ url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY });
  function connect(server: Pick<ViteDevServer, 'middlewares'>) {
    for (const [path, handler, limit] of [
      ['/api/analysis', handle, 2048], ['/api/complaints', complaints, 8192]
    ] as const) server.middlewares.use(path, async (req, res) => {
      try {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > limit) { res.writeHead(413, { 'cache-control': 'no-store' }); res.end(); return; }
          chunks.push(Buffer.from(chunk));
        }
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
        const response = await handler(new Request('http://' + req.headers.host + (req.originalUrl ?? path), {
          method: req.method, headers, body: req.method === 'POST' || req.method === 'PATCH' ? Buffer.concat(chunks) : undefined
        }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch { res.writeHead(400, { 'cache-control': 'no-store' }); res.end(); }
    });
  }
  return {
    server: { watch: { ignored: ['**/.cache', '**/.cache/**'] } },
    plugins: [{name: 'local-analysis', configureServer: connect, configurePreviewServer: connect}],
  };
});
