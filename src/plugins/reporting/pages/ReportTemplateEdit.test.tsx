import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Mock the shell so no AuthContext/Sidebar is needed.
vi.mock('../../../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// The XML editors wrap CodeMirror, which doesn't need exercising here — this
// page's own load/save/gating/probe logic is the thing under test (same
// approach NewsEdit.test.tsx takes with MarkdownEditor).
vi.mock('../components/XmlEditor', () => ({
  XmlEditor: ({ label }: { label?: string }) => <div data-testid={`xml-editor-${label}`} />,
}));
vi.mock('../components/DialogPreview', () => ({
  DialogPreview: () => <div data-testid="dialog-preview" />,
}));

// Mutable auth so a test can revoke report_template.update. `Can` (the REAL
// component, not mocked here) reads this via useAuth() — mocking `Can` itself
// to always render its children would make the permission tests below vacuous.
const auth = vi.hoisted(() => ({
  isSuperAdmin: false,
  hasPermission: (() => true) as (perm: string, ctx?: { clusterId?: string }) => boolean,
}));
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => auth,
}));

// Stub at the picker boundary (as NewsEdit.test does): chips for the value + a button that adds BU1.
vi.mock('../../../components/BusinessUnitMultiSelect', () => ({
  BusinessUnitMultiSelect: ({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) => (
    <div>
      {value.map((c) => <span key={c}>{c}</span>)}
      {!disabled && <button type="button" onClick={() => onChange([...value, 'BU1'])}>pick BU1</button>}
    </div>
  ),
}));

// Sample-data BU picker: stub at the boundary — a button per action, labelled by the page's <Label htmlFor>.
vi.mock('../../../components/BusinessUnitCodePicker', () => ({
  BusinessUnitCodePicker: ({ id, value, onChange }: { id?: string; value: string; onChange: (code: string, option: null) => void }) => (
    <div>
      <span id={id}>{value}</span>
      <button type="button" onClick={() => onChange('T03', null)}>pick T03</button>
      <button type="button" onClick={() => onChange('', null)}>clear BU</button>
    </div>
  ),
}));

vi.mock('../../../services/reportTemplateService', () => ({
  default: {
    // Report Group combobox loads existing list-template groups
    getAll: vi.fn().mockResolvedValue({ data: [], paginate: { total: 0, page: 1, perpage: 100 } }),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    listDbObjects: vi.fn(),
    // Versions sheet probes this on mount; resolve empty so the header button renders harmlessly.
    listVersions: vi.fn().mockResolvedValue([]),
  },
}));

import ReportTemplateEdit from './ReportTemplateEdit';
import reportTemplateService from '../../../services/reportTemplateService';

const asMock = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

// Node 26 exposes bare `localStorage` as undefined; the page reads/writes it
// for the probe-BU picker (see ClusterManagement.test.tsx for precedent).
const makeLocalStorage = () => {
  const store: Record<string, string> = {};
  return {
    setItem: (k: string, v: string) => { store[k] = v; },
    getItem: (k: string) => store[k] ?? null,
    removeItem: (k: string) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
    length: 0,
    key: () => null,
  };
};

const fakeTemplate = {
  id: 'rt1',
  name: 'PR Summary',
  description: 'Purchase request summary report',
  report_group: 'procurement',
  dialog: '<Dialog></Dialog>',
  content: '<Content></Content>',
  is_standard: true,
  allow_business_unit: [],
  deny_business_unit: [],
  is_active: true,
  template_type: 'list',
  builder_key: 'pr-summary',
  source_type: 'function',
  source_name: 'fn_pr_report',
  source_params: { params: [{ filter: 'DateFrom', type: 'date', nullable: false }] },
  created_at: '2026-01-05T10:00:00Z',
  created_by_name: 'Ada Lovelace',
  updated_at: '2026-02-10T10:00:00Z',
  updated_by_name: 'Grace Hopper',
  doc_version: 3,
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/report-templates/new" element={<ReportTemplateEdit />} />
        <Route path="/report-templates/:id/edit" element={<ReportTemplateEdit />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('localStorage', makeLocalStorage());
  auth.isSuperAdmin = false;
  auth.hasPermission = () => true;
});

describe('ReportTemplateEdit (integration)', () => {
  it('loads an existing template, including audit meta in the new single-line style', async () => {
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/rt1/edit');

    expect(await screen.findByRole('heading', { level: 1, name: 'PR Summary' })).toBeInTheDocument();
    // AuditMeta shows relative time on screen (locale/clock-dependent, so not asserted here);
    // the absolute date lives in the `title` tooltip on the ancestor <span> — assert its
    // *format* (YYYY-MM-DD HH:MM:SS), not an exact value, since `absolute()` renders in the
    // test runner's local timezone and a hard-coded date would be flaky across machines.
    expect(screen.getByText(/Created/)).toBeInTheDocument();
    expect(screen.getByText(/by Ada Lovelace/)).toBeInTheDocument();
    const createdTitled = screen.getByText(/Created/).closest('[title]');
    expect(createdTitled).not.toBeNull();
    expect(createdTitled?.getAttribute('title')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(screen.getByText(/Updated/)).toBeInTheDocument();
    expect(screen.getByText(/by Grace Hopper/)).toBeInTheDocument();
  });

  it('renders the read-only description via ReadOnlyField', async () => {
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/rt1/edit');

    expect(await screen.findByText(fakeTemplate.description)).toBeInTheDocument();
  });

  it('starts a new template in edit mode without calling getById', async () => {
    renderAt('/report-templates/new');

    expect(await screen.findByText('New Report Template')).toBeInTheDocument();
    expect(reportTemplateService.getById).not.toHaveBeenCalled();
  });
});

describe('ReportTemplateEdit — loading state', () => {
  it('marks the loading region with role=status', async () => {
    const deferred = createDeferred<{ data: typeof fakeTemplate }>();
    asMock(reportTemplateService.getById).mockReturnValue(deferred.promise);
    renderAt('/report-templates/rt1/edit');

    expect(screen.getByRole('status', { name: /loading report template/i })).toBeInTheDocument();
    deferred.resolve({ data: fakeTemplate });
    expect(await screen.findByRole('heading', { level: 1, name: 'PR Summary' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /loading report template/i })).toBeNull();
  });
});

describe('ReportTemplateEdit — not-found state', () => {
  it('gates the edit shell behind a not-found state on a 404', async () => {
    asMock(reportTemplateService.getById).mockRejectedValue({ response: { status: 404 } });
    renderAt('/report-templates/nope/edit');

    expect(await screen.findByText('Report template not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).toBeNull();
    expect(screen.getByRole('button', { name: /back to report templates/i })).toBeInTheDocument();
  });

  it('treats a 200 carrying no record as not-found', async () => {
    asMock(reportTemplateService.getById).mockResolvedValue({ data: null });
    renderAt('/report-templates/nope/edit');

    expect(await screen.findByText('Report template not found')).toBeInTheDocument();
  });

  it('keeps the retryable inline banner for a transient failure (not not-found)', async () => {
    asMock(reportTemplateService.getById).mockRejectedValue({ response: { status: 500 } });
    renderAt('/report-templates/rt1/edit');

    expect(await screen.findByRole('alert')).toHaveTextContent(/failed to load report template/i);
    expect(screen.queryByText('Report template not found')).toBeNull();
  });
});

describe('ReportTemplateEdit — Edit is gated on report_template.update', () => {
  beforeEach(() => {
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
  });

  it('hides Edit without report_template.update', async () => {
    auth.hasPermission = () => false;
    renderAt('/report-templates/rt1/edit');

    expect(await screen.findByRole('heading', { level: 1, name: 'PR Summary' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).toBeNull();
  });

  it('shows Edit when report_template.update is held (discriminating control)', async () => {
    renderAt('/report-templates/rt1/edit');

    expect(await screen.findByRole('button', { name: /^edit$/i })).toBeInTheDocument();
  });
});

describe('ReportTemplateEdit — remove-parameter control', () => {
  it('has an accessible name via aria-label (was icon-only with no label)', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/rt1/edit');

    await user.click(await screen.findByRole('button', { name: /^edit$/i }));

    expect(screen.getByRole('button', { name: /remove parameter "DateFrom"/i })).toBeInTheDocument();
  });
});

describe('ReportTemplateEdit — DB objects probe', () => {
  it('loads DB objects when a BU is picked, shows FetchErrorState on failure, retries, and clears with the BU', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    asMock(reportTemplateService.listDbObjects)
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ views: [], functions: [{ name: 'fn_pr_report', kind: 'function' }], procedures: [] });
    renderAt('/report-templates/rt1/edit');

    await user.click(await screen.findByRole('button', { name: /^edit$/i }));
    expect(screen.getByText('Sample data from:')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'pick T03' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load DB objects from T03.");

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(reportTemplateService.listDbObjects).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('option', { name: 'fn_pr_report' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();

    // Clearing the BU clears the object list.
    await user.click(screen.getByRole('button', { name: 'clear BU' }));
    expect(screen.queryByRole('option', { name: 'fn_pr_report' })).toBeNull();
    expect(reportTemplateService.listDbObjects).toHaveBeenCalledTimes(2);
  });
});

describe('ReportTemplateEdit — Template Type in Template Info', () => {
  it('renders Template Type before Name in the Template Info card (new template)', async () => {
    renderAt('/report-templates/new');

    const type = await screen.findByLabelText(/Template Type/);
    const name = screen.getByLabelText(/^Name \(EN\)/);
    // Template Type must come first in DOM order.
    expect(type.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('defaults Template Type to empty on a new template', async () => {
    renderAt('/report-templates/new');

    const type = (await screen.findByLabelText(/Template Type/)) as HTMLSelectElement;
    expect(type.value).toBe('');
  });

  it('blocks submit and shows an error when no type is chosen', async () => {
    const user = userEvent.setup();
    renderAt('/report-templates/new');

    // Name/Report Group carry a native HTML `required` attribute — leaving
    // them empty would make jsdom's (and real browsers') constraint
    // validation block requestSubmit() before handleSubmit's JS-level checks
    // ever run. Fill them so this test isolates the new template_type check.
    await user.type(await screen.findByLabelText(/^Name \(EN\)/), 'My Report');
    await user.type(screen.getByLabelText(/Report Group/), 'inventory');
    await user.click(screen.getByRole('button', { name: /create template/i }));

    expect(await screen.findByText('Template type is required')).toBeInTheDocument();
    expect(reportTemplateService.create).not.toHaveBeenCalled();
  });

  it('creates a list template with a chosen type (happy path)', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.create).mockResolvedValue({ data: { id: 'new1' } });
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template format/), 'fastreport');
    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    await user.type(screen.getByLabelText(/^Name \(EN\)/), 'My Report');
    await user.type(screen.getByLabelText(/Report Group/), 'inventory');
    await user.click(screen.getByRole('button', { name: /create template/i }));

    await waitFor(() =>
      expect(reportTemplateService.create).toHaveBeenCalledWith(
        expect.objectContaining({ template_type: 'list', name: 'My Report', report_group: 'inventory' }),
      ),
    );
  });

  it('no longer renders a Template Type control in the Data Source card', async () => {
    renderAt('/report-templates/new');

    // Exactly one Template Type label now (in Template Info, not Data Source).
    expect(await screen.findAllByText(/^Template Type/)).toHaveLength(1);
  });

  it('shows a dash for the read-only Template Type badge on a legacy record with no type', async () => {
    // report_group is deliberately kept non-empty so its own "-" fallback
    // can't be mistaken for the Template Type one.
    asMock(reportTemplateService.getById).mockResolvedValue({
      data: { ...fakeTemplate, template_type: undefined, report_group: 'procurement' },
    });
    renderAt('/report-templates/rt1/edit');

    // Existing record loads read-only (editing=false) — do not click Edit.
    const label = await screen.findByText(/^Template Type/);
    const container = label.closest('div') as HTMLElement;
    expect(within(container).getByText('-')).toBeInTheDocument();
  });
});

describe('ReportTemplateEdit — Report Group forks on Template Type', () => {
  it('is a textbox for list and a select for form', async () => {
    const user = userEvent.setup();
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    expect((screen.getByLabelText(/Report Group/) as HTMLElement).tagName).toBe('INPUT');

    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    const group = screen.getByLabelText(/Report Group/) as HTMLElement;
    expect(group.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'PR' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'EOP' })).toBeInTheDocument();
  });

  it('stores the bare code when a form group is chosen', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.create).mockResolvedValue({ data: { id: 'new1' } });
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template format/), 'fastreport');
    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'form');
    await user.type(screen.getByLabelText(/^Name \(EN\)/), 'Form Report');
    await user.selectOptions(screen.getByLabelText(/Report Group/), 'PO');
    await user.click(screen.getByRole('button', { name: /create template/i }));

    await waitFor(() =>
      expect(reportTemplateService.create).toHaveBeenCalledWith(
        expect.objectContaining({ template_type: 'form', report_group: 'PO' }),
      ),
    );
  });

  it('preserves an out-of-list report_group on an existing form record', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({
      data: { ...fakeTemplate, template_type: 'form', report_group: 'inventory' },
    });
    renderAt('/report-templates/rt1/edit');

    await user.click(await screen.findByRole('button', { name: /^edit$/i }));

    const group = screen.getByLabelText(/Report Group/) as HTMLSelectElement;
    expect(group.value).toBe('inventory');
    expect(screen.getByRole('option', { name: 'inventory' })).toBeInTheDocument();
  });
});

describe('ReportTemplateEdit — Standard hidden + forced in form mode', () => {
  it('hides the Standard checkbox and header badge in form mode', async () => {
    const user = userEvent.setup();
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    expect(screen.getByLabelText('Standard')).toBeInTheDocument();
    expect(screen.getByLabelText('Active')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    expect(screen.queryByLabelText('Standard')).toBeNull();
    expect(screen.getByLabelText('Active')).toBeInTheDocument();
  });

  it('forces is_standard true in the form-mode payload even after unchecking it', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.create).mockResolvedValue({ data: { id: 'new1' } });
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template format/), 'fastreport');
    // Uncheck Standard while in list mode…
    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    await user.click(screen.getByLabelText('Standard'));
    // …then switch to form and save.
    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    await user.type(screen.getByLabelText(/^Name \(EN\)/), 'Form Report');
    await user.selectOptions(screen.getByLabelText(/Report Group/), 'PR');
    await user.click(screen.getByRole('button', { name: /create template/i }));

    await waitFor(() =>
      expect(reportTemplateService.create).toHaveBeenCalledWith(
        expect.objectContaining({ is_standard: true }),
      ),
    );
  });
});

describe('ReportTemplateEdit — BU Scope read-only in form mode', () => {
  it('shows the scope modes in list mode and a locked line in form mode', async () => {
    const user = userEvent.setup();
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    expect(screen.getByRole('radio', { name: 'Only selected' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    expect(screen.queryByRole('radio', { name: 'Only selected' })).toBeNull();
    expect(screen.getByText('All business units (form template)')).toBeInTheDocument();
  });

  it('clears BU scope in the form-mode payload', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.create).mockResolvedValue({ data: { id: 'new1' } });
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template format/), 'fastreport');
    // Pick a BU in list mode…
    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    await user.click(screen.getByRole('radio', { name: 'Only selected' }));
    await user.click(screen.getByRole('button', { name: 'pick BU1' }));
    // …then switch to form and save.
    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    await user.type(screen.getByLabelText(/^Name \(EN\)/), 'Form Report');
    await user.selectOptions(screen.getByLabelText(/Report Group/), 'PR');
    await user.click(screen.getByRole('button', { name: /create template/i }));

    await waitFor(() =>
      expect(reportTemplateService.create).toHaveBeenCalledWith(
        expect.objectContaining({ allow_business_unit: '', deny_business_unit: '' }),
      ),
    );
  });

  it('restores the BU selection when toggling form -> list (lossless)', async () => {
    const user = userEvent.setup();
    renderAt('/report-templates/new');

    await user.selectOptions(await screen.findByLabelText(/Template Type/), 'list');
    await user.click(screen.getByRole('radio', { name: 'All except selected' }));
    await user.click(screen.getByRole('button', { name: 'pick BU1' }));
    expect(screen.getByText('BU1')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Template Type/), 'form');
    await user.selectOptions(screen.getByLabelText(/Template Type/), 'list');

    // Mode and selection survived the round-trip.
    expect(screen.getByRole('radio', { name: 'All except selected' })).toBeChecked();
    expect(screen.getByText('BU1')).toBeInTheDocument();
  });
});

describe('ReportTemplateEdit — revision printed on the report footer', () => {
  const withRevision = { ...fakeTemplate, revision_major: 1, revision_minor: 2 };

  async function editAndChangeDescription(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /^edit$/i }));
    const description = screen.getByLabelText(/^Description \(EN\)/);
    await user.clear(description);
    await user.type(description, 'Changed');
  }

  it('shows the saved revision beside the title', async () => {
    asMock(reportTemplateService.getById).mockResolvedValue({ data: withRevision });
    renderAt('/report-templates/rt1/edit');
    expect(await screen.findByText('Rev. 1.2')).toBeInTheDocument();
  });

  it('saves as a minor bump unless Major is picked, and names the revision each one gives', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({ data: withRevision });
    asMock(reportTemplateService.update).mockResolvedValue({ data: { id: 'rt1', doc_version: 4 } });
    renderAt('/report-templates/rt1/edit');
    await editAndChangeDescription(user);

    const group = screen.getByRole('radiogroup', { name: /revision of this save/i });
    expect(within(group).getByRole('radio', { name: 'Minor 1.3' })).toHaveAttribute('aria-checked', 'true');
    expect(within(group).getByRole('radio', { name: 'Major 2.0' })).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() =>
      expect(reportTemplateService.update).toHaveBeenCalledWith(
        'rt1',
        expect.objectContaining({ revision_bump: 'minor', doc_version: 3 }),
      ),
    );
  });

  it('sends a major bump when Major is picked', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({ data: withRevision });
    asMock(reportTemplateService.update).mockResolvedValue({ data: { id: 'rt1', doc_version: 4 } });
    renderAt('/report-templates/rt1/edit');
    await editAndChangeDescription(user);

    await user.click(screen.getByRole('radio', { name: 'Major 2.0' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() =>
      expect(reportTemplateService.update).toHaveBeenCalledWith(
        'rt1',
        expect.objectContaining({ revision_bump: 'major' }),
      ),
    );
  });

  it('hides the choice on a backend that has no revision yet', async () => {
    const user = userEvent.setup();
    asMock(reportTemplateService.getById).mockResolvedValue({ data: fakeTemplate });
    renderAt('/report-templates/rt1/edit');
    await user.click(await screen.findByRole('button', { name: /^edit$/i }));
    expect(screen.queryByRole('radiogroup', { name: /revision of this save/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Rev\. /)).not.toBeInTheDocument();
  });
});
