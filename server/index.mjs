// SERVER/INDEX.MJS — Standalone production server for ARBITER Web Ver 1.0 (serves dist/ + /api/agent/*).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleAgentChat, handleAgentHealth, handleAgentTts, handleMcpManifest } from './agentCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

// Lightweight .env loader (no external dotenv dependency required)
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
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

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.bin': 'application/octet-stream',
  '.ico': 'image/x-icon',
};

const PORT = Number(process.env.AGENT_PORT || 5190);

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 2_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/agent/health') {
    sendJson(res, 200, handleAgentHealth());
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/agent/mcp') {
    sendJson(res, 200, handleMcpManifest());
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/agent/tts') {
    try {
      const raw = await readBody(req);
      const payload = raw ? JSON.parse(raw) : {};
      const result = await handleAgentTts(payload);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 200, { ok: false, fallback: 'browser_speech', reason: err?.message ?? 'TTS error' });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/agent/chat') {
    try {
      const raw = await readBody(req);
      const payload = raw ? JSON.parse(raw) : {};
      const result = await handleAgentChat(payload);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { error: err?.message ?? 'Invalid request' });
    }
    return;
  }

  // Static files from dist/
  let filePath = path.join(DIST, urlPath === '/' ? 'index.html' : path.normalize(urlPath));
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('dist/ not built yet. Run: npm run build');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  const h = handleAgentHealth();
  console.log(`ARBITER Web v${h.version} (${h.ref}) listening on http://localhost:${PORT}`);
  console.log(`Providers -> SCNet.AI: ${h.providers.scnet} | Gemini: ${h.providers.gemini} | OpenAI: ${h.providers.openai} | Local Fallback: true`);
});
