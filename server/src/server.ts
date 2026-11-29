// API-server för InstantView Shop: RPC över HTTP, realtidshändelser och
// livebildrutor över WebSocket, samt den byggda webbappen som statiska filer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Store, ApiError, PUBLIC_METHODS, ACTOR_METHODS } from '../../app/src/core/store.ts';
import { seedDB } from '../../app/src/core/seed.ts';
import type { DB, StoreEvent } from '../../app/src/core/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const DATA = process.env.DATA_FILE ?? path.join(here, '../data/db.json');
const WEB = process.env.WEB_DIR ?? path.join(here, '../../app/dist');

function load(): DB {
  try { return JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch { return seedDB(); }
}
const store = new Store(load());
let saveTimer: NodeJS.Timeout | null = null;
store.onChange = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.mkdirSync(path.dirname(DATA), { recursive: true });
    fs.writeFileSync(DATA + '.tmp', JSON.stringify(store.db));
    fs.renameSync(DATA + '.tmp', DATA);
  }, 300);
};

const publicSet = new Set<string>(PUBLIC_METHODS);
const actorSet = new Set<string>(ACTOR_METHODS);

function rpc(method: string, args: unknown[], actor: string | null) {
  if (method === 'resetDemo') { store.db = seedDB(); store.onChange?.(); broadcast({ type: 'reset' }); return true; }
  const fn = (store as any)[method];
  if (typeof fn !== 'function') throw new ApiError('not_found', 'Okänd metod.');
  if (publicSet.has(method)) return fn.apply(store, args);
  if (actorSet.has(method)) return fn.apply(store, [actor, ...args]);
  throw new ApiError('not_found', 'Okänd metod.');
}

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-actor');
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  if (url.pathname === '/rpc' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 15e6) req.destroy(); });
    req.on('end', () => {
      try {
        const { method, args } = JSON.parse(body);
        // OBS: piloten identifierar användaren med x-actor (demoinloggning). Ersätts av riktig inloggning med MFA (DR-01).
        const result = rpc(String(method), Array.isArray(args) ? args : [], (req.headers['x-actor'] as string) || null);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, result }));
      } catch (e) {
        const err = e as ApiError;
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, code: err.code ?? 'error', message: err.message }));
      }
    });
    return;
  }
  // Statisk webbapp med SPA-fallback så att varulänkar fungerar utan app (WEB-01)
  let file = path.join(WEB, decodeURIComponent(url.pathname));
  if (!file.startsWith(WEB)) { res.writeHead(400).end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(WEB, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('Webbappen är inte byggd. Kör "npm run build:web" i app/.'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// ---------- WebSocket: händelser och livebild ----------
const wss = new WebSocketServer({ server, path: '/ws' });
const watchers = new Map<WebSocket, Set<string>>();

function broadcast(e: StoreEvent) {
  const msg = JSON.stringify({ type: 'event', event: e });
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(msg);
}
store.subscribe(broadcast);

wss.on('connection', (ws) => {
  watchers.set(ws, new Set());
  ws.on('message', (raw) => {
    let m: any;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m.type === 'watch') watchers.get(ws)!.add(String(m.tableId));
    else if (m.type === 'unwatch') watchers.get(ws)!.delete(String(m.tableId));
    else if (m.type === 'frame') {
      // Bildrutor är redan ansiktsmaskade av kameraklienten; omaskade rutor skickas aldrig hit.
      try {
        const r = store.cameraFrame(String(m.token), { paused: !!m.paused, aspect: Number(m.aspect) || undefined });
        ws.send(JSON.stringify({ type: 'frame-ack', broadcast: r.broadcast }));
        if (!r.broadcast || !m.data) return;
        const out = JSON.stringify({ type: 'frame', tableId: r.tableId, data: m.data, at: Date.now() });
        for (const [c, set] of watchers) if (set.has(r.tableId) && c.readyState === WebSocket.OPEN) c.send(out);
      } catch (e) {
        ws.send(JSON.stringify({ type: 'camera-error', message: (e as Error).message }));
      }
    }
  });
  ws.on('close', () => watchers.delete(ws));
});

// Upptäck tappade sändningar och utgångna reservationer
const lastMode = new Map<string, string>();
setInterval(() => {
  store.sweep();
  for (const t of store.db.tables) {
    const m = store.displayMode(t);
    if (lastMode.get(t.id) !== m) { if (lastMode.has(t.id)) store.emitTable(t); lastMode.set(t.id, m); }
  }
}, 2000);

server.listen(PORT, () => console.log(`InstantView Shop server på http://localhost:${PORT}`));
