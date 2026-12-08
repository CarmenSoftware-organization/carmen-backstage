import api from './api';
import { appSecretHeader } from './appIdentity';

const BASE = '/api-system/plugins';

export type PluginStatus = 'active' | 'inactive';

/** สิ่งที่ plugin ต้องการจาก host · What a plugin needs from the host (from its signed `plugin.json`). */
export interface PluginRequires {
  /** ช่วงเวอร์ชันของ host เช่น `>=1.2.0 <2.0.0` */
  host: string;
  /** id ใน `globalThis.__carmen` ที่ plugin ใช้ เช่น `npm/react`, `core/hooks/useTranslation` */
  shared: string[];
  /** ช่วงเวอร์ชันของ `@carmen/backstage-plugin-sdk` เช่น `>=1.0.0 <2.0.0` (ไม่มีใน zip ที่ยังไม่ใช้ SDK) */
  sdk?: string;
}

/** แถวที่ host ใช้ตอนบูต · One entry of the boot list. */
export interface ActivePlugin {
  id: string;
  version: string;
  /** โฟลเดอร์ของไฟล์ plugin — relative กับ API base URL หรือเป็น URL เต็ม · ends with `/` */
  base_url: string;
  entry: string;
  css: string[];
  requires: PluginRequires;
}

/** แถวในหน้า Plugins · One row of the Plugins page. */
export interface InstalledPlugin extends ActivePlugin {
  name: string;
  slug: string;
  status: PluginStatus;
  description?: string;
  size_bytes?: number;
  doc_version?: number;
  created_at?: string;
  updated_at?: string;
  updated_by_name?: string;
}

const unwrap = <T>(response: { data?: { data?: T } | T }): T =>
  ((response.data as { data?: T })?.data ?? response.data) as T;

const pluginService = {
  /**
   * รายชื่อ plugin ที่เปิดอยู่ ใช้ตอนบูต เปิดให้ทุกคน (ไม่ต้องล็อกอิน)
   * ใช้ fetch ตรง ไม่ผ่าน `api` — interceptor ของ `api` พาคนที่ยังไม่ล็อกอินไปหน้า login ซึ่งจะบูตใหม่วนไม่จบ
   *
   * Public boot list. Plain `fetch`, not `api`: the `api` request interceptor sends a signed-out user to
   * /login with a full reload, and that reload would boot (and redirect) again forever.
   */
  getActive: async (): Promise<ActivePlugin[]> => {
    const base = import.meta.env.REACT_APP_API_BASE_URL ?? '';
    const res = await fetch(`${base}${BASE}/active`, {
      headers: { 'x-app-id': import.meta.env.REACT_APP_API_APP_ID ?? '', ...appSecretHeader() },
    });
    if (!res.ok) throw new Error(`GET ${BASE}/active → ${res.status}`);
    return unwrap<ActivePlugin[]>({ data: await res.json() }) ?? [];
  },

  /** ทุก plugin ที่ติดตั้ง (super admin) · Every installed plugin. */
  getAll: async (): Promise<InstalledPlugin[]> => unwrap<InstalledPlugin[]>(await api.get(BASE)) ?? [],

  /**
   * อัปโหลด zip ที่เซ็นแล้ว — ติดตั้งใหม่ หรืออัปเกรดถ้า id เดิมมีอยู่ (สถานะเดิมคงไว้)
   * Uploads a signed zip: installs it, or upgrades an existing id keeping its status.
   */
  upload: async (file: File): Promise<InstalledPlugin> => {
    const form = new FormData();
    form.append('file', file);
    return unwrap<InstalledPlugin>(await api.post(BASE, form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },

  setStatus: async (id: string, status: PluginStatus, docVersion?: number): Promise<InstalledPlugin> =>
    unwrap<InstalledPlugin>(
      await api.patch(`${BASE}/${encodeURIComponent(id)}/status`, {
        status,
        ...(docVersion !== undefined ? { doc_version: docVersion } : {}),
      }),
    ),

  remove: async (id: string): Promise<void> => {
    await api.delete(`${BASE}/${encodeURIComponent(id)}`);
  },
};

export default pluginService;
