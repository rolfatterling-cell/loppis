import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, getActor, onActorChange, actorReady } from './client';
import type { StoreEvent, User } from '../core/types';

export function useActorId() {
  return useSyncExternalStore(onActorChange, getActor, getActor);
}

export function useMe(): User | null {
  const id = useActorId();
  const { data } = useData<User | null>(() => (id ? api.call('me').catch(() => null) : Promise.resolve(null)), [id]);
  return data ?? null;
}

/** Hämtar data och hämtar om vid realtidshändelser (pris, lager, status). */
export function useData<T>(fetcher: () => Promise<T>, deps: unknown[], filter?: (e: StoreEvent) => boolean) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const fRef = useRef(fetcher); fRef.current = fetcher;
  const filterRef = useRef(filter); filterRef.current = filter;
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    await actorReady;
    try {
      const d = await fRef.current();
      if (my === seq.current) { setData(d); setError(null); }
    } catch (e: any) {
      if (my === seq.current) setError({ code: e.code ?? 'error', message: e.message });
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => { setLoading(true); reload(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let t: any = null;
    const un = api.subscribe((e) => {
      if (filterRef.current && e.type !== 'reset' && !filterRef.current(e)) return;
      clearTimeout(t);
      t = setTimeout(reload, 120);
    });
    return () => { un(); clearTimeout(t); };
  }, [reload]);

  return { data, error, loading, reload };
}

/** Kör en åtgärd och fångar felmeddelandet för visning. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true); setError(null);
    try { return await fn(); } catch (e: any) { setError(e.message ?? String(e)); return undefined; } finally { setBusy(false); }
  }, []);
  return { busy, error, setError, run };
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(i); }, [intervalMs]);
  return now;
}
