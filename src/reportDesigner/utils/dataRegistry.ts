/**
 * Data Registry: central place to register data sources by id, with an
 * in-memory cache (5 min TTL), optional auto-refresh for API sources and
 * change listeners. State is module-scoped (a singleton).
 */

import { devLog } from "../../utils/errorParser";
import type { DataSource } from '../types';
import { executeQuery } from '../services/api';

// ─── Internal state ───────────────────────────────────────────

interface CacheEntry {
  data: Record<string, any>[];
  timestamp: number; // fetched at (epoch ms)
  expiresAt: number; // epoch ms
}

const CACHE_TTL = 5 * 60 * 1000;

const dataCache = new Map<string, CacheEntry>();
const registeredSources = new Map<string, DataSource>();
const refreshTimers = new Map<string, ReturnType<typeof setInterval>>();

type DataChangeListener = (sourceId: string, data: Record<string, any>[]) => void;
const listeners = new Set<DataChangeListener>();

function notifyListeners(sourceId: string, data: Record<string, any>[]) {
  listeners.forEach(fn => {
    try { fn(sourceId, data); } catch { /* a bad listener must not break the others */ }
  });
}

function putInCache(sourceId: string, data: Record<string, any>[]) {
  const now = Date.now();
  dataCache.set(sourceId, { data, timestamp: now, expiresAt: now + CACHE_TTL });
}

// ─── Registration ─────────────────────────────────────────────

/** Register a data source; inline JSON data is cached straight away. */
export function registerDataSource(ds: DataSource): void {
  registeredSources.set(ds.id, ds);
  if (ds.type === 'json' && ds.data) putInCache(ds.id, ds.data);
}

/** Remove a source together with its cache entry and refresh timer. */
export function unregisterDataSource(sourceId: string): void {
  registeredSources.delete(sourceId);
  dataCache.delete(sourceId);
  const timer = refreshTimers.get(sourceId);
  if (timer !== undefined) {
    clearInterval(timer);
    refreshTimers.delete(sourceId);
  }
}

// ─── Fetching ─────────────────────────────────────────────────

/** Rows of a registered source: cached when fresh, otherwise fetched by source type. */
export async function getDataSourceData(sourceId: string): Promise<Record<string, any>[]> {
  const cached = dataCache.get(sourceId);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const ds = registeredSources.get(sourceId);
  if (!ds) return [];

  let data: Record<string, any>[];
  switch (ds.type) {
    case 'json':
      data = ds.data || [];
      break;
    case 'api':
      data = await fetchApiData(ds);
      break;
    case 'database':
      data = await fetchDatabaseData(ds);
      break;
    default:
      data = [];
  }

  putInCache(sourceId, data);
  notifyListeners(sourceId, data);
  return data;
}

/** GET/POST an API source; follows the first field's `path` into the response if set. Returns [] on any failure. */
async function fetchApiData(ds: DataSource): Promise<Record<string, any>[]> {
  if (!ds.url) return [];

  try {
    const options: RequestInit = {
      method: ds.method || 'GET',
      headers: ds.headers ? { ...ds.headers } : { 'Content-Type': 'application/json' },
    };
    if (ds.method === 'POST' && ds.body) options.body = ds.body;

    const response = await fetch(ds.url, options);
    if (!response.ok) return [];

    const result = await response.json();
    if (ds.fields.length > 0 && ds.fields[0].path) {
      let node = result;
      for (const segment of ds.fields[0].path.split('.')) node = node?.[segment];
      return Array.isArray(node) ? node : [];
    }
    if (Array.isArray(result)) return result;
    return Array.isArray(result?.data) ? result.data : [];
  } catch {
    return [];
  }
}

/** Run a database source's query through the backend; [] when it fails or is unavailable. */
async function fetchDatabaseData(ds: DataSource): Promise<Record<string, any>[]> {
  if (!ds.connectionString || !ds.query) return [];

  try {
    const result = await executeQuery({
      type: 'database',
      connectionString: ds.connectionString,
      query: ds.query,
    });
    if (result.error) {
      devLog(`Database query error for "${ds.name}":`, result.error);
      return [];
    }
    return result.data;
  } catch {
    return [];
  }
}

// ─── Convenience registration ─────────────────────────────────

/** Register inline JSON rows; field names/types are inferred from the first row. */
export function registerJsonData(
  id: string,
  name: string,
  data: Record<string, any>[],
): DataSource {
  const first = data[0] || {};
  const fields = Object.keys(first).map(key => ({
    name: key,
    type: typeof first[key] === 'number' ? 'number' as const :
          typeof first[key] === 'boolean' ? 'boolean' as const :
          'string' as const,
  }));

  const ds: DataSource = { id, name, type: 'json', data, fields };
  registerDataSource(ds);
  return ds;
}

/** Register an API source (GET by default). */
export function registerApiDataSource(
  id: string,
  name: string,
  url: string,
  method: 'GET' | 'POST' = 'GET',
  headers?: Record<string, string>,
  body?: string,
): DataSource {
  const ds: DataSource = { id, name, type: 'api', url, method, headers, body, fields: [] };
  registerDataSource(ds);
  return ds;
}

// ─── Auto-refresh & cache control ─────────────────────────────

/** Re-fetch an API source every `intervalMs`; a non-positive interval turns it off. */
export function setAutoRefresh(sourceId: string, intervalMs: number): void {
  const existing = refreshTimers.get(sourceId);
  if (existing !== undefined) clearInterval(existing);

  if (intervalMs <= 0) {
    refreshTimers.delete(sourceId);
    return;
  }

  const timer = setInterval(async () => {
    const ds = registeredSources.get(sourceId);
    if (ds && ds.type === 'api') {
      await refreshDataSource(sourceId);
    }
  }, intervalMs);

  refreshTimers.set(sourceId, timer);
}

/** Drop the cache entry and fetch again. */
export async function refreshDataSource(sourceId: string): Promise<Record<string, any>[]> {
  dataCache.delete(sourceId);
  return getDataSourceData(sourceId);
}

/** Clear the cache of one source. */
export function invalidateCache(sourceId: string): void {
  dataCache.delete(sourceId);
}

/** Clear every cache entry. */
export function invalidateAllCaches(): void {
  dataCache.clear();
}

// ─── Queries & observation ────────────────────────────────────

/** Ids of all registered sources. */
export function getRegisteredSourceIds(): string[] {
  return Array.from(registeredSources.keys());
}

/** Listen for data updates; returns an unsubscribe function. */
export function addDataChangeListener(listener: DataChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ─── Band data ────────────────────────────────────────────────

/** Rows for a band's data source (first source when none is named); JSON inline, others via the registry. */
export async function resolveBandData(
  dataSourceId: string | undefined,
  dataSources: DataSource[],
): Promise<Record<string, any>[]> {
  const ds = dataSourceId
    ? dataSources.find(d => d.id === dataSourceId)
    : dataSources[0];

  if (!ds) return [];
  if (ds.type === 'json') return ds.data || [];
  return getDataSourceData(ds.id);
}

// ─── Cleanup ──────────────────────────────────────────────────

/** Stop timers and clear all registry state. */
export function disposeDataRegistry(): void {
  refreshTimers.forEach(timer => clearInterval(timer));
  refreshTimers.clear();
  dataCache.clear();
  registeredSources.clear();
  listeners.clear();
}
