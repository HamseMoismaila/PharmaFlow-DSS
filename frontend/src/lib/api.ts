/**
 * PharmaFlow DSS — FastAPI client.
 *
 * Every call targets the live FastAPI/DuckDB backend (`http://localhost:8000/api`).
 * If the backend is unreachable (network error, timeout, or non-2xx), the client falls back
 * to the deterministic in-browser calibrated synthetic dataset in `mockData.ts` and tags the
 * payload `data_origin: "mock_fallback"` so pages always label the data honestly.
 *
 * Usage in pages:
 *   const { data, loading, source, reload } = useApi(() => api.overview(), []);
 *   // or imperatively:
 *   const { data, source } = await api.replenishment();
 */
import type {
  BulkActionRequest,
  BulkActionResponse,
  DataPreview,
  DataStatus,
  ExpiryFilters,
  ExpiryResponse,
  ForecastDetailResponse,
  ForecastHorizon,
  ForecastsResponse,
  HealthResponse,
  InventoryDetailResponse,
  InventoryFilters,
  InventoryResponse,
  OverviewResponse,
  ReplenishmentPatch,
  ReplenishmentPatchResponse,
  ReplenishmentResponse,
  ResetResult,
  ResponseSource,
  SettingsPatch,
  SettingsResponse,
  SimulationResult,
  SimulationRunRequest,
  SimulationScenariosResponse,
  UploadResult,
} from '@/types/pharmaflow';
import { mock } from './mockData';

export const API_BASE: string =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? 'http://localhost:8000/api';

const TIMEOUT_MS = 6000;
/** After a failed call, skip the network for this long and serve fallback immediately. */
const RETRY_BACKOFF_MS = 15000;

export interface ApiResult<T> {
  data: T;
  source: ResponseSource;
}

// ───────────────────────── Connection state (observable) ─────────────────────────
export type ConnectionState = 'unknown' | 'live' | 'fallback';
let connection: ConnectionState = 'unknown';
let lastFailureAt = 0;
const listeners = new Set<(s: ConnectionState) => void>();

function setConnection(s: ConnectionState) {
  if (s !== connection) {
    connection = s;
    listeners.forEach((l) => l(s));
  }
}
export function getConnectionState() {
  return connection;
}
export function subscribeConnection(fn: (s: ConnectionState) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ───────────────────────── Core request helpers ─────────────────────────
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function rawFetch(path: string, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, signal: ctrl.signal });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        detail = body?.detail ? (typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)) : detail;
      } catch {
        /* ignore */
      }
      throw new ApiError(detail || `HTTP ${res.status}`, res.status);
    }
    return res;
  } finally {
    clearTimeout(t);
  }
}

function withFallbackOrigin<T>(data: T): T {
  if (data && typeof data === 'object' && 'data_origin' in (data as object)) {
    return { ...(data as object), data_origin: 'mock_fallback' } as T;
  }
  return data;
}

/**
 * Try the live API; on any failure, serve the deterministic synthetic fallback.
 * `strict` calls (validation errors the user must see, e.g. 4xx on upload) are rethrown.
 */
async function request<T>(
  path: string,
  fallback: () => T | Promise<T>,
  init?: RequestInit,
  opts: { rethrowClientErrors?: boolean } = {},
): Promise<ApiResult<T>> {
  const skipNetwork = connection === 'fallback' && Date.now() - lastFailureAt < RETRY_BACKOFF_MS;
  if (!skipNetwork) {
    try {
      const res = await rawFetch(path, init);
      const data = (await res.json()) as T;
      setConnection('live');
      return { data, source: 'api' };
    } catch (err) {
      if (opts.rethrowClientErrors && err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setConnection('live');
        throw err;
      }
      lastFailureAt = Date.now();
      setConnection('fallback');
      if (import.meta.env.DEV) console.info(`[PharmaFlow] API unreachable for ${path} — using calibrated synthetic fallback.`);
    }
  }
  const data = await fallback();
  return { data: withFallbackOrigin(data), source: 'fallback' };
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

function qs(params: object) {
  const p = new URLSearchParams();
  Object.entries(params as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

// ───────────────────────── Endpoints ─────────────────────────
export const api = {
  health: () => request<HealthResponse>('/health', mock.health),

  overview: () => request<OverviewResponse>('/overview', mock.overview),

  inventory: (filters: InventoryFilters = {}) =>
    request<InventoryResponse>(`/inventory${qs(filters)}`, () => mock.inventory(filters)),

  inventoryDetail: (skuId: string) =>
    request<InventoryDetailResponse>(`/inventory/${encodeURIComponent(skuId)}`, () => mock.inventoryDetail(skuId)),

  forecasts: () => request<ForecastsResponse>('/forecasts', mock.forecasts),

  forecastDetail: (skuId: string, horizon: ForecastHorizon = 60) =>
    request<ForecastDetailResponse>(`/forecasts/${encodeURIComponent(skuId)}?horizon=${horizon}`, () =>
      mock.forecastDetail(skuId, horizon),
    ),

  replenishment: () => request<ReplenishmentResponse>('/replenishment', mock.replenishment),

  patchReplenishment: (skuId: string, patch: ReplenishmentPatch) =>
    request<ReplenishmentPatchResponse>(
      `/replenishment/${encodeURIComponent(skuId)}`,
      () => mock.patchReplenishment(skuId, patch),
      json('PATCH', patch),
    ),

  bulkReplenishment: (body: BulkActionRequest) =>
    request<BulkActionResponse>('/replenishment/bulk-action', () => mock.bulkReplenishment(body), json('POST', body)),

  /** Returns CSV text (live export from backend, or client-generated from fallback data). */
  exportReplenishmentCSV: async (status: 'all' | 'Approved' = 'all'): Promise<ApiResult<string>> => {
    try {
      const res = await rawFetch(`/replenishment/export?status=${status}`);
      setConnection('live');
      return { data: await res.text(), source: 'api' };
    } catch {
      lastFailureAt = Date.now();
      setConnection('fallback');
      return { data: mock.exportReplenishmentCSV(status), source: 'fallback' };
    }
  },

  expiry: (filters: ExpiryFilters = {}) =>
    request<ExpiryResponse>(`/expiry${qs(filters)}`, () => mock.expiry(filters)),

  simulationScenarios: () => request<SimulationScenariosResponse>('/simulation/scenarios', mock.simulationScenarios),

  runSimulation: (body: SimulationRunRequest) =>
    request<SimulationResult>('/simulation/run', () => mock.runSimulation(body), json('POST', body)),

  dataStatus: () => request<DataStatus>('/data/status', mock.dataStatus),

  dataPreview: (table: string, limit = 100, search = '') =>
    request<DataPreview>(`/data/preview${qs({ table, limit, search })}`, () => mock.dataPreview(table, limit, search)),

  uploadData: (file: File, tableName?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (tableName) fd.append('table_name', tableName);
    return request<UploadResult>('/data/upload', () => mock.uploadData(file, tableName), { method: 'POST', body: fd }, {
      rethrowClientErrors: true,
    });
  },

  resetSynthetic: () => request<ResetResult>('/data/reset-synthetic', mock.resetSynthetic, json('POST')),

  settings: () => request<SettingsResponse>('/settings', mock.settings),

  patchSettings: (patch: SettingsPatch) =>
    request<SettingsResponse>('/settings', () => mock.patchSettings(patch), json('PATCH', patch)),
};

export type Api = typeof api;
