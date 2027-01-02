import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 2_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const txt = Buffer.concat(chunks).toString('utf8');
        resolve(txt ? JSON.parse(txt) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function attachAgentMiddleware(middlewares: {
  use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
}): void {
  loadDotEnvIfPresent();
  middlewares.use((req, res, next) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath !== '/api/agent/health' && urlPath !== '/api/agent/chat' && urlPath !== '/api/agent/mcp' && urlPath !== '/api/agent/tts') {
      next();
      return;
    }
    void (async () => {
      // Dynamic import via URL so Vite TS config builds cleanly without bundling Node SDK
      // @ts-expect-error ESM runtime module loaded dynamically in Vite server middleware
      const core = await import('./server/agentCore.mjs');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'GET' && urlPath === '/api/agent/health') {
        res.statusCode = 200;
        res.end(JSON.stringify(core.handleAgentHealth()));
        return;
      }
      if (req.method === 'GET' && urlPath === '/api/agent/mcp') {
        res.statusCode = 200;
        res.end(JSON.stringify(core.handleMcpManifest()));
        return;
      }
      if (req.method === 'POST' && urlPath === '/api/agent/tts') {
        const payload = await readJsonBody(req);
        const result = await core.handleAgentTts(payload);
        res.statusCode = 200;
        res.end(JSON.stringify(result));
        return;
      }
      if (req.method === 'POST' && urlPath === '/api/agent/chat') {
        const payload = await readJsonBody(req);
        const result = await core.handleAgentChat(payload);
        res.statusCode = 200;
        res.end(JSON.stringify(result));
        return;
      }
      res.statusCode = 405;
      res.end(JSON.stringify({ error: 'Method not allowed' }));
    })().catch((err: unknown) => {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    });
  });
}

function arbiterAgentApiPlugin(): Plugin {
  return {
    name: 'arbiter-agent-api',
    configureServer(server) {
      attachAgentMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachAgentMiddleware(server.middlewares);
    },
  };
}

// base './' để bản dựng sẵn chạy được ở bất cứ thư mục nào, kể cả đường dẫn có dấu tiếng Việt
export default defineConfig({
  base: './',
  plugins: [react(), arbiterAgentApiPlugin()],
  server: { host: 'localhost', port: 5188, strictPort: false },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 3000, assetsInlineLimit: 0 },
});
