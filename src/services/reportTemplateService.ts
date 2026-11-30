import api from './api';
import { buildQuery } from '../utils/buildQuery';
import type { PaginateParams, ApiListResponse, LocalizedText } from '../types';
import type { RevisionBump } from '../utils/reportRevision';

export type ReportSourceType = "view" | "function" | "procedure";

export type ReportTemplateType = 'form' | 'list';

export type CalculationMethod = 'fifo' | 'average' | 'average_per_location';

export interface ReportSourceParam {
  filter: string;
  type?: string;
  nullable?: boolean;
}

export interface ReportSourceParams {
  params?: ReportSourceParam[];
}

export interface ReportTemplate {
  id: string;
  name: string;
  description?: string;
  name_i18n?: LocalizedText | null;
  description_i18n?: LocalizedText | null;
  view_name?: string | null;
  orientation?: 'portrait' | 'landscape';
  signature_config?: { blocks: Array<{ key: string; label: string; required?: boolean }> };
  // write-only label: makes the resulting version show as "import"
  change_type?: 'import';
  report_group: string;
  template_type?: ReportTemplateType;
  // set once on create, never sent on update; absent on backends that predate it (see templateFormat())
  template_format?: 'fastreport' | 'carmen_report_designer';
  dialog: string;
  content: string;
  export_xml?: string | null;
  is_standard: boolean;
  // Meaningful only for template_type === 'form'. At most one live form
  // template per report_group may be true — enforced by a DB partial unique
  // index, not the application (see ReportTemplateEdit.tsx submit payload).
  is_default: boolean;
  // list templates only — absent on older backends (treated as run=true, export=false)
  allow_run?: boolean;
  allow_export?: boolean;
  allow_business_unit?: unknown;
  deny_business_unit?: unknown;
  // empty / absent = supports every calculation method
  calculation_methods?: CalculationMethod[];
  is_active: boolean;
  builder_key?: string;
  source_type?: ReportSourceType;
  source_name?: string | null;
  source_params?: ReportSourceParams;
  created_at?: string;
  created_by_id?: string;
  updated_at?: string;
  updated_by_id?: string;
  doc_version?: number; // optimistic-lock token
  // revision printed on the report footer ("Rev. 1.2") — absent on backends that predate it
  revision_major?: number;
  revision_minor?: number;
  // write-only: how this save moves the revision (omitted = minor on the server)
  revision_bump?: RevisionBump;
}

export type ReportTemplateVersionChange = 'create' | 'update' | 'restore' | 'import';

export interface ReportTemplateVersionSummary {
  id: string;
  version: number;
  change_type: ReportTemplateVersionChange;
  restored_from_version?: number | null;
  // revision right after this write ("1.2"); null on versions written before revisions existed
  revision?: string | null;
  created_at?: string;
  created_by_id?: string | null;
  created_by_name?: string;
  audit?: unknown;
}

export type ReportTemplateSnapshot = Omit<
  ReportTemplate,
  | 'id'
  | 'doc_version'
  | 'created_at'
  | 'created_by_id'
  | 'updated_at'
  | 'updated_by_id'
  | 'change_type'
  | 'revision_major'
  | 'revision_minor'
  | 'revision_bump'
>;

export interface ReportTemplateVersion extends ReportTemplateVersionSummary {
  snapshot: ReportTemplateSnapshot;
}

const defaultSearchFields = ['name', 'description', 'report_group'];

const reportTemplateService = {
  getAll: async (paginate: PaginateParams = {}): Promise<ApiListResponse<ReportTemplate>> => {
    const response = await api.get(
      `/api-system/report-templates?${buildQuery(paginate, defaultSearchFields)}`,
    );
    return response.data;
  },

  getById: async (id: string) => {
    const response = await api.get(`/api-system/report-templates/${id}`);
    return response.data;
  },

  create: async (data: Partial<ReportTemplate>) => {
    const response = await api.post('/api-system/report-templates', data);
    return response.data;
  },

  update: async (id: string, data: Partial<ReportTemplate>) => {
    const response = await api.put(`/api-system/report-templates/${id}`, data);
    return response.data;
  },

  /**
   * Switch the default form template within a report_group. Enforces the
   * "at most one default per group" invariant client-side by UNSETTING the
   * current default before SETTING the new one — the DB partial unique index
   * would reject two live defaults, so ordering here is load-bearing.
   *
   * Both writes are partial PUTs: the backend preserves fields omitted from an
   * update payload (see ReportTemplateEdit submit comment), so sending only
   * { is_default, doc_version } leaves the rest of each record intact.
   */
  setGroupDefault: async ({
    current,
    target,
  }: {
    current: { id: string; doc_version?: number } | null;
    target: { id: string; doc_version?: number };
  }): Promise<void> => {
    if (current && current.id === target.id) return;
    if (current) {
      // สลับฟอร์มเริ่มต้นไม่เปลี่ยนหน้าตาใบพิมพ์ — คงเลข revision ไว้
      await api.put(`/api-system/report-templates/${current.id}`, {
        is_default: false,
        revision_bump: 'none',
        ...(current.doc_version != null ? { doc_version: current.doc_version } : {}),
      });
    }
    await api.put(`/api-system/report-templates/${target.id}`, {
      is_default: true,
      revision_bump: 'none',
      ...(target.doc_version != null ? { doc_version: target.doc_version } : {}),
    });
  },

  listVersions: async (id: string): Promise<ReportTemplateVersionSummary[]> => {
    const response = await api.get(`/api-system/report-templates/${id}/versions`);
    const body = response.data?.data ?? response.data;
    return Array.isArray(body) ? body : [];
  },

  getVersion: async (id: string, version: number): Promise<ReportTemplateVersion> => {
    const response = await api.get(`/api-system/report-templates/${id}/versions/${version}`);
    return response.data?.data ?? response.data;
  },

  restoreVersion: async (
    id: string,
    version: number,
    docVersion: number,
  ): Promise<{ id: string; doc_version: number }> => {
    const response = await api.post(`/api-system/report-templates/${id}/versions/${version}/restore`, {
      doc_version: docVersion,
    });
    return response.data?.data ?? response.data;
  },

  delete: async (id: string) => {
    const response = await api.delete(`/api-system/report-templates/${id}`);
    return response.data;
  },

  /**
   * List views, functions, and stored procedures available in the tenant
   * schema of the given business unit. Used by the Edit form's Source Name
   * picker. Returns shape: { views: [{name,kind}], functions: [...], procedures: [...] }.
   */
  listDbObjects: async (
    buCode: string,
  ): Promise<{
    views: Array<{ name: string; kind: string }>;
    functions: Array<{ name: string; kind: string }>;
    procedures: Array<{ name: string; kind: string }>;
  }> => {
    const response = await api.get(
      `/api-system/report-templates/db-objects?bu_code=${encodeURIComponent(buCode)}`,
    );
    // Gateway wraps data in `data` field per Result.ok
    return response.data?.data ?? response.data;
  },

  /**
   * Data sources for the Carmen Report Designer (micro-report via the gateway). form templates get the
   * columns their report group's .frx declares with a placeholder row; list templates the saved
   * template's dataset with real rows. An empty `sources` comes with a `note` saying why.
   * แหล่งข้อมูลให้ Carmen Report Designer: form อ่านคอลัมน์จาก .frx ของกลุ่ม, list ใช้ข้อมูลจริงของ template
   */
  designerSources: async (
    buCode: string,
    body: { template_id?: string; report_group: string; template_type: string },
  ): Promise<DesignerSourcesResult> => {
    const response = await api.post(
      `/api-system/report-templates/designer-sources?bu_code=${encodeURIComponent(buCode)}`,
      body,
    );
    const data = (response.data?.data ?? response.data) as Partial<DesignerSourcesResult> | undefined;
    return { sources: data?.sources ?? [], origin: data?.origin ?? '', note: data?.note, bu: data?.bu };
  },
};

export interface DesignerSourceField {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean';
}

export interface DesignerSource {
  key: string;
  name: string;
  fields: DesignerSourceField[];
  sample: Record<string, unknown>[];
}

export interface DesignerSourcesResult {
  sources: DesignerSource[];
  /** `frx:<template name>` or `data:<source>`; '' when there are no sources. */
  origin: string;
  note?: string;
  /** Business-unit values (`BU.HotelName`, ...) for the designer Preview; absent on older backends. */
  bu?: Record<string, string>;
}

export default reportTemplateService;
