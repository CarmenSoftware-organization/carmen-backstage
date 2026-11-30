/**
 * API service layer for the Carmen Report Designer.
 *
 * This build is a static site, so every call first tries the optional backend
 * under /api and degrades gracefully when it is not there:
 *   - report CRUD falls back to localStorage (keys prefixed `rd-report:`)
 *   - database query / connection tests throw a clear "not available" error
 *   - API field discovery fetches the URL straight from the browser
 *
 * Backend endpoints (when present):
 *   POST /api/reports, GET /api/reports/:id, GET /api/reports, DELETE /api/reports/:id
 *   POST /api/data/query, POST /api/data/test, POST /api/data/fields
 */

const API_BASE = '/api';
const STORE_PREFIX = 'rd-report:';

const NO_DB_MESSAGE = 'A database backend is not available in this build. Use a JSON or API data source instead.';

/** Thrown when the backend answered with something that is not a usable JSON API response. */
class BackendUnavailable extends Error {}

/** JSON request against the backend; throws BackendUnavailable if it is missing or not JSON. */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (e) {
    throw new BackendUnavailable(e instanceof Error ? e.message : 'Network error');
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('json');
  if (res.status === 404 || res.status === 405 || res.status === 501) {
    throw new BackendUnavailable(`API ${res.status}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    // A non-JSON error page (static host rewrite, proxy error) means there is no real backend.
    if (!isJson) throw new BackendUnavailable(`API ${res.status}`);
    throw new Error(`API ${res.status}: ${body || res.statusText}`);
  }
  if (!isJson) throw new BackendUnavailable('Backend returned a non-JSON response');
  try {
    return (await res.json()) as T;
  } catch {
    throw new BackendUnavailable('Backend returned invalid JSON');
  }
}

// ─── Local storage fallback ───────────────────────────────────

function lsGetItem(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function lsKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORE_PREFIX)) keys.push(k);
    }
  } catch { /* storage unavailable */ }
  return keys;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ─── Report CRUD ──────────────────────────────────────────────

export interface ReportMeta {
  id: string;
  name: string;
  updatedAt: string;
}

export async function saveReport(report: Record<string, any>): Promise<{ id: string }> {
  try {
    return await request<{ id: string }>('/reports', {
      method: 'POST',
      body: JSON.stringify(report),
    });
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  const id: string = report.id || newId();
  const stored: Record<string, any> = { ...report, id };
  localStorage.setItem(
    STORE_PREFIX + id,
    JSON.stringify({ id, name: stored.name || id, updatedAt: new Date().toISOString(), report: stored }),
  );
  return { id };
}

export async function loadReport(id: string): Promise<Record<string, any>> {
  try {
    return await request<Record<string, any>>(`/reports/${encodeURIComponent(id)}`);
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  const raw = lsGetItem(STORE_PREFIX + id);
  if (!raw) throw new Error(`Report not found: ${id}`);
  try {
    return JSON.parse(raw).report;
  } catch {
    throw new Error(`Stored report is corrupted: ${id}`);
  }
}

export async function listReports(): Promise<ReportMeta[]> {
  try {
    return await request<ReportMeta[]>('/reports');
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  const out: ReportMeta[] = [];
  for (const key of lsKeys()) {
    try {
      const entry = JSON.parse(lsGetItem(key) || '');
      out.push({ id: entry.id, name: entry.name, updatedAt: entry.updatedAt });
    } catch { /* skip corrupted entries */ }
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function deleteReport(id: string): Promise<void> {
  try {
    await request(`/reports/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return;
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  try { localStorage.removeItem(STORE_PREFIX + id); } catch { /* ignore */ }
}

// ─── Data Source Operations ───────────────────────────────────

export interface QueryRequest {
  type: 'database';
  connectionString: string;
  query: string;
  params?: Record<string, any>;
}

export interface QueryResult {
  data: Record<string, any>[];
  fields: { name: string; type: string }[];
  rowCount: number;
  error?: string;
}

export interface TestConnectionRequest {
  type: 'database' | 'api';
  connectionString?: string;
  query?: string;
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  fields?: { name: string; type: string }[];
  sampleData?: Record<string, any>[];
}

export interface DiscoverFieldsRequest {
  type: 'api' | 'database';
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  connectionString?: string;
  query?: string;
  dataPath?: string;
}

export interface DiscoverFieldsResult {
  fields: { name: string; type: string }[];
  sampleData: Record<string, any>[];
}

/** Run a database query through the backend (unavailable in the static build). */
export async function executeQuery(req: QueryRequest): Promise<QueryResult> {
  try {
    return await request<QueryResult>('/data/query', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch (e) {
    if (e instanceof BackendUnavailable) throw new Error(NO_DB_MESSAGE);
    throw e;
  }
}

/** Test a data source connection. API sources can be tested straight from the browser. */
export async function testConnection(req: TestConnectionRequest): Promise<TestConnectionResult> {
  try {
    return await request<TestConnectionResult>('/data/test', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  if (req.type === 'api' && req.url) {
    try {
      const { fields, sampleData } = await discoverFromUrl({ ...req, type: 'api' });
      return { success: true, message: `Connected. ${fields.length} field(s) found.`, fields, sampleData };
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err) };
    }
  }
  throw new Error(NO_DB_MESSAGE);
}

/** Infer a field type from a sample value. */
function inferType(v: unknown): string {
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'boolean';
  if (v !== null && typeof v === 'object') return 'object';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/.test(v) && !isNaN(Date.parse(v))) return 'date';
  return 'string';
}

/** Pull the array of rows out of a JSON payload, optionally following a dotted path. */
function extractRows(json: any, dataPath?: string): Record<string, any>[] {
  let node = json;
  if (dataPath) {
    for (const seg of dataPath.split('.').filter(Boolean)) node = node?.[seg];
  }
  if (Array.isArray(node)) return node;
  if (node && typeof node === 'object') {
    if (Array.isArray(node.data)) return node.data;
    // First array-valued property, otherwise treat the object as a single row.
    const firstArray = Object.values(node).find(Array.isArray) as Record<string, any>[] | undefined;
    if (firstArray) return firstArray;
    return [node];
  }
  return [];
}

async function discoverFromUrl(req: DiscoverFieldsRequest): Promise<DiscoverFieldsResult> {
  if (!req.url) throw new Error('A URL is required to discover fields.');
  const method = (req.method || 'GET').toUpperCase();
  const init: RequestInit = { method, headers: req.headers ? { ...req.headers } : undefined };
  if (method === 'POST' && req.body) {
    init.body = req.body;
    init.headers = { 'Content-Type': 'application/json', ...(req.headers || {}) };
  }
  let res: Response;
  try {
    res = await fetch(req.url, init);
  } catch (e) {
    throw new Error(`Could not fetch ${req.url}: ${e instanceof Error ? e.message : 'network error'} (the server may block cross-origin requests).`);
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status} ${res.statusText}`);
  let json: any;
  try {
    json = await res.json();
  } catch {
    throw new Error('The response was not valid JSON.');
  }
  const rows = extractRows(json, req.dataPath);
  const sample = rows.slice(0, 10);
  const first = sample[0];
  const fields = first && typeof first === 'object'
    ? Object.keys(first).map(name => ({ name, type: inferType(first[name]) }))
    : [];
  return { fields, sampleData: sample };
}

/** Discover the fields of an API source (backend if present, else directly from the browser). */
export async function discoverFields(req: DiscoverFieldsRequest): Promise<DiscoverFieldsResult> {
  try {
    return await request<DiscoverFieldsResult>('/data/fields', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
  }
  if (req.type === 'api') return discoverFromUrl(req);
  throw new Error(NO_DB_MESSAGE);
}
