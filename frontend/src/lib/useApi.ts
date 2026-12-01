import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { getConnectionState, subscribeConnection, type ApiResult, type ConnectionState } from './api';
import type { ResponseSource } from '@/types/pharmaflow';

export interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  source: ResponseSource | null;
  reload: () => Promise<void>;
  /** Replace data locally (optimistic updates) */
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

/** Fetch with automatic synthetic fallback. Re-runs when `deps` change. */
export function useApi<T>(fetcher: () => Promise<ApiResult<T>>, deps: DependencyList = []): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<ResponseSource | null>(null);
  const reqId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fetcher, deps);

  const reload = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await run();
      if (id !== reqId.current) return;
      setData(res.data);
      setSource(res.source);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : 'Unexpected error');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, source, reload, setData };
}

/** Live/fallback connection indicator for the top bar. */
export function useConnectionState(): ConnectionState {
  const [s, setS] = useState<ConnectionState>(getConnectionState());
  useEffect(() => subscribeConnection(setS), []);
  return s;
}
