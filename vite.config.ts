import { defineConfig, loadEnv, type ViteDevServer } from 'vite';
import { createHandler } from './server/endpoint.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'GEMINI_');
  const handle = createHandler({ GEMINI_ENABLED: env.GEMINI_ENABLED, GEMINI_API_KEY: env.GEMINI_API_KEY }, fetch, true);
  function connect(server: Pick<ViteDevServer, 'middlewares'>) {
    server.middlewares.use('/api/analysis', async (req, res) => {
      try {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 2048) { res.writeHead(413); res.end(); return; }
          chunks.push(Buffer.from(chunk));
        }
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
        const response = await handle(new Request('http://' + req.headers.host + '/api/analysis', {
          method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks).toString('utf8') : undefined
        }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch { res.writeHead(400); res.end(); }
    });
  }
  return {plugins: [{name: 'local-analysis', configureServer: connect, configurePreviewServer: connect}]};
});
