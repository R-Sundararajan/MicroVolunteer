import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { Profile } from '@microvolunteer/shared';
import { campus, errorMessage } from './api';
import type { DataSource } from './api';
import { demo } from './demo';
import { standaloneDemo } from './runtime';

interface AppState {
  source: DataSource;
  isDemo: boolean;
  base: string;
  viewer: Profile | null;
  loading: boolean;
  sessionError: string | null;
  revision: number;
  refresh: () => void;
}
const Context = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isDemo = standaloneDemo || pathname === '/demo' || pathname.startsWith('/demo/');
  const source = isDemo ? demo : campus;
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((previous) => previous + 1), []);
  const result = useResource(source.me, revision);
  return <Context.Provider value={{
    source, isDemo, base: isDemo ? '/demo' : '', viewer: result.data?.profile ?? null,
    loading: result.loading, sessionError: result.error, revision, refresh,
  }}>{children}</Context.Provider>;
}

export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error('App context is unavailable.');
  return context;
}

export function useResource<T>(load: () => Promise<T>, revision = 0, retain = false) {
  const [result, setResult] = useState<{ load: typeof load; revision: number; data?: T; error?: string }>();
  const current = result?.load === load && result.revision === revision ? result : undefined;
  useEffect(() => {
    let active = true;
    void load().then(
      (data) => { if (active) setResult({ load, revision, data }); },
      (error: unknown) => { if (active) setResult({ load, revision, error: errorMessage(error) }); },
    );
    return () => { active = false; };
  }, [load, revision]);
  return { data: current?.data ?? (retain && !current && result?.load === load ? result.data : undefined), error: current?.error ?? null, loading: !current };
}
