import { useCallback, useEffect, useRef, useState } from 'react';
import { api, request, ApiError, setCsrfToken, type Catalog, type Me, type Session, type World } from './api';

const POLL_MS = 10_000;
const WORLD_EVERY = 3; // refresh the public map every third poll (~30 s)

export type ActionResult = { ok: true; me: Me } | { ok: false; error: unknown };

export interface GameState {
  needsCountry: boolean;
  session: Session | null;
  bootError: unknown;
  world: World | null;
  worldError: unknown;
  catalog: Catalog | null;
  catalogError: unknown;
  me: Me | null;
  meError: unknown;
  /** True when the most recent background refresh failed; last good data is kept. */
  offline: boolean;
  syncing: boolean;
  lastSync: number | null;
  busy: boolean;
  retryBoot: () => void;
  refreshNow: () => void;
  login: (username: string, password: string) => Promise<ActionResult | { ok: true }>;
  register: (username: string, password: string, countryId: string) => Promise<ActionResult | { ok: true }>;
  logout: () => Promise<void>;
  /** Runs an economy command; on success the returned Me replaces local state. */
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
}

/** Keeps the previous object when the JSON payload is unchanged, avoiding re-render churn. */
function useStableState<T>(initial: T) {
  const [value, setValue] = useState<T>(initial);
  const lastJson = useRef<string>('');
  const set = useCallback((next: T) => {
    const json = JSON.stringify(next);
    if (json === lastJson.current) return;
    lastJson.current = json;
    setValue(next);
  }, []);
  return [value, set] as const;
}

export function useGame(): GameState {
  const [needsCountry,setNeedsCountry]=useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [bootError, setBootError] = useState<unknown>(null);
  const [world, setWorld] = useStableState<World | null>(null);
  const [worldError, setWorldError] = useState<unknown>(null);
  const [catalog, setCatalog] = useStableState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState<unknown>(null);
  const [me, setMe] = useStableState<Me | null>(null);
  const [meError, setMeError] = useState<unknown>(null);
  const [offline, setOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [bootNonce, setBootNonce] = useState(0);

  const sessionRef = useRef<Session | null>(null);
  const tick = useRef(0);
  const inFlight = useRef(false);
  const privateRevision = useRef(0);

  const applySession = useCallback((next: Session) => {
    privateRevision.current += 1;
    setCsrfToken(next.csrfToken);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const loadSession = useCallback(async () => {
    const next = await api.session();
    applySession(next);
    return next;
  }, [applySession]);

  const loadWorld = useCallback(async () => {
    try {
      setWorld(await api.world());
      setWorldError(null);
      return true;
    } catch (err) {
      setWorldError(err);
      return false;
    }
  }, [setWorld]);

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await api.catalog());
      setCatalogError(null);
      return true;
    } catch (err) {
      setCatalogError(err);
      return false;
    }
  }, [setCatalog]);

  const loadMe = useCallback(async (): Promise<boolean> => {
    if (!sessionRef.current?.authenticated) return true;
    const revision = ++privateRevision.current;
    try {
      const next = await api.me();
      if (revision !== privateRevision.current) return true;
      setMe(next);
      setNeedsCountry(false);
      setMeError(null);
      return true;
    } catch (err) {
      if (revision !== privateRevision.current) return true;
      if(err instanceof ApiError&&err.status===404){
        try {
          const enrollment=await request<{needsCountry:boolean}>('GET','/api/season/enrollment');
          if(revision!==privateRevision.current)return true;
          if(enrollment.needsCountry){setMe(null);setNeedsCountry(true);setMeError(null);return true;}
        } catch { /* report the original failure */ }
      }
      if (err instanceof ApiError && err.status === 401) {
        // Session expired elsewhere: fall back to an anonymous session.
        try {
          await loadSession();
        } catch {
          /* handled as offline below */
        }
        setMe(null);
        return true;
      }
      setMeError(err);
      return false;
    }
  }, [loadSession, setMe]);

  // Boot: session + public data in parallel.
  useEffect(() => {
    let cancelled = false;
    setBootError(null);
    (async () => {
      const [sessionResult] = await Promise.allSettled([loadSession(), loadWorld(), loadCatalog()]);
      if (cancelled) return;
      if (sessionResult.status === 'rejected') {
        setBootError(sessionResult.reason);
        return;
      }
      if (sessionResult.value.authenticated) await loadMe();
      if (!cancelled) setLastSync(Date.now());
    })();
    return () => {
      cancelled = true;
    };
  }, [bootNonce, loadSession, loadWorld, loadCatalog, loadMe]);

  const refresh = useCallback(
    async (includeWorld: boolean) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setSyncing(true);
      try {
        const tasks: Promise<boolean>[] = [loadMe()];
        if (includeWorld) tasks.push(loadWorld());
        // Live admin publication can change prices, durations and production without a restart.
        tasks.push(loadCatalog());
        const results = await Promise.all(tasks);
        const failed = results.some((ok) => !ok);
        setOffline(failed);
        if (!failed) setLastSync(Date.now());
      } finally {
        inFlight.current = false;
        setSyncing(false);
      }
    },
    [loadMe, loadWorld, loadCatalog, catalog],
  );

  // Poll ~10 s while the tab is visible; refresh immediately on return.
  useEffect(() => {
    if (!session) return;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      tick.current += 1;
      void refresh(tick.current % WORLD_EVERY === 0 || !world);
    };
    const id = window.setInterval(run, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [session, refresh, world]);

  const afterAuth = useCallback(
    async (result: Session) => {
      applySession(result);
      // Refetch the session so the CSRF token matches the newly issued session.
      try {
        await loadSession();
      } catch {
        /* keep the token from the auth response */
      }
      await loadMe();
      setLastSync(Date.now());
    },
    [applySession, loadSession, loadMe],
  );

  const authWith = useCallback(
    async (fn: () => Promise<Session>) => {
      setBusy(true);
      try {
        const result = await fn();
        await afterAuth(result);
        return { ok: true as const };
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          await loadSession().catch(() => undefined);
        }
        return { ok: false as const, error };
      } finally {
        setBusy(false);
      }
    },
    [afterAuth, loadSession],
  );

  const login = useCallback(
    (username: string, password: string) => authWith(() => api.login(username, password)),
    [authWith],
  );
  const register = useCallback(
    (username: string, password: string, countryId: string) => authWith(() => api.register(username, password, countryId)),
    [authWith],
  );

  const logout = useCallback(async () => {
    setBusy(true);
    try {
      await api.logout();
    } catch {
      /* even if the request fails, re-read the session below */
    }
    privateRevision.current += 1;
    setMe(null);
    setMeError(null);
    setNeedsCountry(false);
    try {
      await loadSession();
    } catch (err) {
      setBootError(err);
    } finally {
      setBusy(false);
    }
  }, [loadSession, setMe]);

  const act = useCallback(
    async (command: () => Promise<Me>): Promise<ActionResult> => {
      setBusy(true);
      try {
        const next = await command();
        // A delayed poll must not overwrite the newer command response.
        privateRevision.current += 1;
        setMe(next);
        setMeError(null);
        setOffline(false);
        setLastSync(Date.now());
        return { ok: true, me: next };
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.status === 403) await loadSession().catch(() => undefined); // stale CSRF token
          if (error.status === 401) {
            await loadSession().catch(() => undefined);
            setMe(null);
          } else {
            // Re-read authoritative state so the UI reflects what really happened.
            void loadMe();
          }
        } else {
          void loadMe();
        }
        return { ok: false, error };
      } finally {
        setBusy(false);
      }
    },
    [loadSession, loadMe, setMe],
  );

  return {
    needsCountry,
    session,
    bootError,
    world,
    worldError,
    catalog,
    catalogError,
    me,
    meError,
    offline,
    syncing,
    lastSync,
    busy,
    retryBoot: () => setBootNonce((n) => n + 1),
    refreshNow: () => void refresh(true),
    login,
    register,
    logout,
    act,
  };
}
