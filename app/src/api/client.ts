// Klientlager: samma API mot antingen servern (EXPO_PUBLIC_API_URL) eller ett
// inbyggt demoläge där affärslogiken körs lokalt i appen/webbläsaren.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { Store, ACTOR_METHODS } from '../core/store';
import { seedDB } from '../core/seed';
import type { DB, StoreEvent } from '../core/types';

type Listener = (e: StoreEvent) => void;
type FrameListener = (data: string) => void;

export class ApiFailure extends Error { constructor(public code: string, message: string) { super(message); } }

const actorMethods = new Set<string>(ACTOR_METHODS);
const DB_KEY = 'iv-db-v3';

let actor: string | null = null;
const actorListeners = new Set<() => void>();
export function getActor() { return actor; }
export function setActor(id: string | null) {
  actor = id;
  AsyncStorage.setItem('iv-actor', id ?? '').catch(() => {});
  actorListeners.forEach((l) => l());
}
export function onActorChange(fn: () => void) { actorListeners.add(fn); return () => { actorListeners.delete(fn); }; }

interface Transport {
  ready: Promise<void>;
  call(method: string, args: unknown[]): Promise<any>;
  subscribe(fn: Listener): () => void;
  sendFrame(token: string, data: string | null, paused: boolean, aspect: number): Promise<{ broadcast: boolean; error?: string }>;
  watchFrames(tableId: string, fn: FrameListener): () => void;
}

// ---------------- Lokalt demoläge ----------------
function localTransport(): Transport {
  let store!: Store;
  const listeners = new Set<Listener>();
  const frameWatchers = new Map<string, Set<FrameListener>>();
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('instantview') : null;
  let saveTimer: any = null;
  const emit = (e: StoreEvent) => listeners.forEach((l) => l(e));

  const attach = (db: DB) => {
    store = new Store(db);
    store.subscribe(emit);
    store.onChange = () => {
      if (saveTimer) return;
      saveTimer = setTimeout(async () => {
        saveTimer = null;
        try { await AsyncStorage.setItem(DB_KEY, JSON.stringify(store.db)); } catch {}
        bc?.postMessage({ type: 'db' });
      }, 150);
    };
  };

  const ready = (async () => {
    let db: DB | null = null;
    try { const raw = await AsyncStorage.getItem(DB_KEY); if (raw) db = JSON.parse(raw); } catch {}
    attach(db ?? seedDB());
  })();

  // Andra flikar (t.ex. kameraläget) ändrar databasen: läs in och uppdatera vyer
  if (bc) bc.onmessage = async (ev) => {
    const m = ev.data;
    if (m?.type === 'db') {
      try { const raw = await AsyncStorage.getItem(DB_KEY); if (raw) { store.db = JSON.parse(raw); emit({ type: 'reset' }); } } catch {}
    } else if (m?.type === 'frame') {
      frameWatchers.get(m.tableId)?.forEach((f) => f(m.data));
    }
  };

  const lastMode = new Map<string, string>();
  setInterval(() => {
    if (!store) return;
    store.sweep();
    for (const t of store.db.tables) {
      const mode = store.displayMode(t);
      if (lastMode.has(t.id) && lastMode.get(t.id) !== mode) store.emitTable(t);
      lastMode.set(t.id, mode);
    }
  }, 2000);

  return {
    ready,
    async call(method, args) {
      await ready;
      if (method === 'resetDemo') { attach(seedDB()); store.onChange?.(); emit({ type: 'reset' }); return true; }
      const fn = (store as any)[method];
      if (typeof fn !== 'function') throw new ApiFailure('not_found', 'Okänd metod ' + method);
      try {
        const r = actorMethods.has(method) ? fn.apply(store, [actor, ...args]) : fn.apply(store, args);
        return JSON.parse(JSON.stringify(r ?? null)); // som över nätverket: inga delade referenser
      } catch (e: any) { throw new ApiFailure(e.code ?? 'error', e.message); }
    },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async sendFrame(token, data, paused, aspect) {
      await ready;
      try {
        const r = store.cameraFrame(token, { paused, aspect });
        // Uppdatera databasen sällan för att inte belasta lagringen
        if (!paused && r.broadcast && data) {
          frameWatchers.get(r.tableId)?.forEach((f) => f(data));
          bc?.postMessage({ type: 'frame', tableId: r.tableId, data });
        }
        store.onChange?.();
        return { broadcast: r.broadcast };
      } catch (e: any) { return { broadcast: false, error: e.message }; }
    },
    watchFrames(tableId, fn) {
      if (!frameWatchers.has(tableId)) frameWatchers.set(tableId, new Set());
      frameWatchers.get(tableId)!.add(fn);
      return () => { frameWatchers.get(tableId)?.delete(fn); };
    },
  };
}

// ---------------- Server ----------------
function remoteTransport(base: string): Transport {
  const listeners = new Set<Listener>();
  const frameWatchers = new Map<string, Set<FrameListener>>();
  let ws: WebSocket | null = null;
  let pendingAck: ((r: { broadcast: boolean; error?: string }) => void)[] = [];
  const wsUrl = base.replace(/^http/, 'ws') + '/ws';

  const connect = () => {
    ws = new WebSocket(wsUrl);
    ws.onopen = () => { for (const id of frameWatchers.keys()) ws!.send(JSON.stringify({ type: 'watch', tableId: id })); listeners.forEach((l) => l({ type: 'reset' })); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.type === 'event') listeners.forEach((l) => l(m.event));
      else if (m.type === 'frame') frameWatchers.get(m.tableId)?.forEach((f) => f(m.data));
      else if (m.type === 'frame-ack') pendingAck.shift()?.({ broadcast: m.broadcast });
      else if (m.type === 'camera-error') pendingAck.shift()?.({ broadcast: false, error: m.message });
    };
    ws.onclose = () => { pendingAck.forEach((p) => p({ broadcast: false, error: 'Anslutningen bröts' })); pendingAck = []; setTimeout(connect, 1500); };
  };
  connect();

  return {
    ready: Promise.resolve(),
    async call(method, args) {
      const res = await fetch(base + '/rpc', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-actor': actor ?? '' },
        body: JSON.stringify({ method, args }),
      });
      const j = await res.json();
      if (!j.ok) throw new ApiFailure(j.code, j.message);
      return j.result;
    },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    sendFrame(token, data, paused, aspect) {
      return new Promise((resolve) => {
        if (!ws || ws.readyState !== 1) return resolve({ broadcast: false, error: 'Ingen anslutning till servern' });
        pendingAck.push(resolve);
        ws.send(JSON.stringify({ type: 'frame', token, data, paused, aspect }));
      });
    },
    watchFrames(tableId, fn) {
      if (!frameWatchers.has(tableId)) frameWatchers.set(tableId, new Set());
      frameWatchers.get(tableId)!.add(fn);
      if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'watch', tableId }));
      return () => { frameWatchers.get(tableId)?.delete(fn); };
    },
  };
}

function resolveBase(): string | null {
  const v = process.env.EXPO_PUBLIC_API_URL;
  if (!v) return null;
  if (v === 'same-origin' && Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return v.replace(/\/$/, '');
}

const base = resolveBase();
export const mode: 'local' | 'remote' = base ? 'remote' : 'local';
const transport: Transport = base ? remoteTransport(base) : localTransport();

export const actorReady = (async () => {
  try { const a = await AsyncStorage.getItem('iv-actor'); if (a) actor = a; } catch {}
  await transport.ready;
})();

export const api = {
  call: <T = any>(method: string, ...args: unknown[]): Promise<T> => transport.call(method, args),
  subscribe: transport.subscribe,
  sendFrame: transport.sendFrame,
  watchFrames: transport.watchFrames,
};
