import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import DbObjectFleet from './DbObjectFleet';
import sqlQueryService from '../../services/sqlQueryService';
import dbObjectService from '../../services/dbObjectService';
import type { DbObjectFingerprint, DbObjectRegistryEntry, DbObjectRegistryRow, DbObjectSpec } from '../../../../types';

vi.mock('../../../../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const hasPermission = vi.fn();
vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({ hasPermission }),
}));

vi.mock('../../../../services/businessUnitService', () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({
      data: [
        { id: '1', code: 'A1', name: 'Hotel A', is_active: true, db_schema: 'A_SCHEMA' },
        { id: '2', code: 'B1', name: 'Hotel B', is_active: true, db_schema: 'B_SCHEMA' },
        { id: '3', code: 'C1', name: 'Hotel C', is_active: true, db_schema: 'c_schema' },
        { id: '4', code: 'OFF', name: 'Inactive', is_active: false, db_schema: 'OFF' },
        { id: '5', code: 'NOSCHEMA', name: 'No schema', is_active: true, db_schema: null },
      ],
      paginate: { total: 5, page: 1, perpage: 100 },
    }),
  },
}));

vi.mock('../../services/sqlQueryService', () => ({
  default: {
    getFingerprints: vi.fn(),
    getPortableDefinition: vi.fn(),
    applyPortableDdl: vi.fn(),
  },
}));

vi.mock('../../services/dbObjectService', () => ({
  default: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    importFromBu: vi.fn(),
    uploadFile: vi.fn(),
    activity: vi.fn(),
    activityRecent: vi.fn(),
    activityDetail: vi.fn(),
    approve: vi.fn(),
    deployLog: vi.fn(),
    applyToBu: vi.fn(),
  },
}));

// CodeMirror needs layout APIs jsdom lacks — same textarea stand-in SqlWorkbench.test uses.
// CodeMirror's merge view needs layout APIs jsdom lacks: show both sides as plain text.
vi.mock('./SqlDiffView', () => ({
  SqlDiffView: ({ original, current }: { original: string; current: string }) => (
    <div>
      <pre aria-label="bu side">{original}</pre>
      <pre aria-label="central side">{current}</pre>
    </div>
  ),
}));

vi.mock('../sqlWorkbench/SqlEditor', () => ({
  SqlEditor: ({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly?: boolean }) => (
    <textarea aria-label="sql" value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const view = (name: string, hash: string): DbObjectFingerprint => ({ type: 'view', name, identity_args: '', hash });
// v_same: every BU matches the registry. v_diff: A1 matches, B1 differs from it, C1 lacks it.
// v_loose exists in A1 + B1 only and has no registry row.
const FINGERPRINTS: Record<string, DbObjectFingerprint[]> = {
  A1: [view('v_same', 'h1'), view('v_diff', 'x'), view('v_loose', 'l')],
  B1: [view('v_same', 'h1'), view('v_diff', 'OLD'), view('v_loose', 'l')],
  C1: [view('v_same', 'h1')],
};
const REGISTRY: DbObjectRegistryRow[] = [
  { ...view('v_same', 'h1'), id: 'id-same', doc_version: 0, approved: true, has_spec: true },
  { ...view('v_diff', 'x'), id: 'id-diff', doc_version: 2, approved: true, has_spec: true },
];
// The editor holds only the body; the header is the backend's.
const DIFF_SQL = 'SELECT 1';
const entryOf = (id: string, over: Partial<DbObjectRegistryEntry> = {}): DbObjectRegistryEntry => {
  const row = REGISTRY.find((r) => r.id === id) as DbObjectRegistryRow;
  const spec: DbObjectSpec = { type: 'view', name: row.name, body: 'SELECT 1' };
  return { ...row, spec, definition: `CREATE OR REPLACE VIEW "${row.name}" AS\nSELECT 1;\n`, ...over };
};

const svc = vi.mocked(sqlQueryService);
const reg = vi.mocked(dbObjectService);

const renderPage = () =>
  render(
    <MemoryRouter>
      <DbObjectFleet />
    </MemoryRouter>,
  );

const openDiffObject = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: /v_diff/ }));
  await waitFor(() => expect(screen.getByLabelText('sql')).toHaveValue(DIFF_SQL));
};

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  svc.getFingerprints.mockImplementation(async (code: string) => ({
    bu_code: code,
    schema: code,
    objects: FINGERPRINTS[code],
  }));
  svc.getPortableDefinition.mockImplementation(async (code, ref) => ({
    bu_code: code,
    schema: code,
    ...ref,
    hash: 'x',
    definition: `CREATE OR REPLACE VIEW ${ref.name} AS SELECT 0;\n`,
  }));
  reg.applyToBu.mockImplementation(async (code, _id, _action, dryRun) => ({
    bu_code: code,
    schema: code,
    dry_run: dryRun,
    statements: 1,
    duration_ms: 3,
  }));
  reg.list.mockResolvedValue(REGISTRY);
  reg.get.mockImplementation(async (id: string) => entryOf(id));
  reg.update.mockImplementation(async (id, input) =>
    entryOf(id, { spec: input.spec, doc_version: 3, hash: 'edited', approved: false }),
  );
  reg.approve.mockImplementation(async (id) => entryOf(id, { approved: true }));
  reg.deployLog.mockResolvedValue([]);
  reg.activity.mockResolvedValue([]);
  reg.activityRecent.mockResolvedValue({ data: [], paginate: { page: 1, perpage: 50, total: 0 } });
  reg.importFromBu.mockResolvedValue({ bu_code: 'A1', created: 1, updated: 0, unchanged: 0, missing: [] });
});

describe('DbObjectFleet', () => {
  it('lists the central definitions and counts how the BUs stand against them', async () => {
    renderPage();
    await waitFor(() => expect(svc.getFingerprints).toHaveBeenCalledTimes(3));
    expect(svc.getFingerprints.mock.calls.map((c) => c[0]).sort()).toEqual(['A1', 'B1', 'C1']);
    const tiles = await screen.findByRole('group', { name: /filter objects by status/i });
    await waitFor(() => expect(within(tiles).getByRole('button', { name: /central definitions/i })).toHaveTextContent('2'));
    expect(within(tiles).getByRole('button', { name: /matches in every bu/i })).toHaveTextContent('1');
    expect(within(tiles).getByRole('button', { name: /need applying/i })).toHaveTextContent('1');
    expect(within(tiles).getByRole('button', { name: /to import from a bu/i })).toHaveTextContent('1');
    // an object only BUs hold is not a row of the list
    expect(screen.queryByRole('button', { name: /^v_loose/ })).toBeNull();
  });

  it('shows each BU as matching, differing from central or not installed, and targets the ones that need it', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(reg.get).toHaveBeenCalledWith('id-diff');
    const table = within(screen.getByRole('region', { name: /central definition and bus/i }));
    expect(table.getByRole('row', { name: /A1/ })).toHaveTextContent('Matches central');
    expect(table.getByRole('row', { name: /B1/ })).toHaveTextContent('Differs from central');
    expect(table.getByRole('row', { name: /C1/ })).toHaveTextContent('Not installed');
    expect(screen.queryByText(/variant/i)).toBeNull();
    expect(screen.queryByText(/^source$/i)).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Apply to A1' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Apply to B1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Apply to C1' })).toBeChecked();
    // comparing is offered for the BU that differs, against the central definition
    // a labelled button, not a bare icon, so it can be found
    expect(screen.getByRole('button', { name: /compare b1 with the central definition/i })).toHaveTextContent('Compare');
    expect(screen.queryByRole('button', { name: /compare a1/i })).toBeNull();
  });

  it('shows the body and the composed DDL — no form for the header', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(screen.queryByLabelText('Kind')).toBeNull();
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(screen.queryByText('Arguments')).toBeNull();
    // the composed DDL is shown, read-only, as the backend returned it
    expect(screen.getByText(/CREATE OR REPLACE VIEW "v_diff" AS/)).toBeInTheDocument();
  });

  it('compares a BU that differs with the central definition in a popup, both sides labelled', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    await user.click(screen.getByRole('button', { name: /compare b1 with the central definition/i }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('B1 now ↔ central definition')).toBeInTheDocument();
    expect(svc.getPortableDefinition).toHaveBeenCalledWith('B1', { type: 'view', name: 'v_diff', identity_args: '' });
    expect(dialog.getByText('B1 now')).toBeInTheDocument();
    expect(dialog.getByText('Central definition')).toBeInTheDocument();
    expect(dialog.getByLabelText('bu side')).toHaveTextContent('SELECT 0');
    expect(dialog.getByLabelText('central side')).toHaveTextContent(/CREATE OR REPLACE VIEW "v_diff" AS/);
  });

  it('saves an edited body as a spec; the edit is unapproved and cannot be applied until approved', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(screen.getByText('Approved')).toBeInTheDocument();
    const tryBtn = screen.getByRole('button', { name: /try on 2 bu/i });

    await user.type(screen.getByLabelText('sql'), ' AS n');
    expect(tryBtn).toBeDisabled();
    expect(screen.getByText(/save the definition first/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(reg.update).toHaveBeenCalledWith('id-diff', {
        spec: { type: 'view', name: 'v_diff', body: 'SELECT 1 AS n' },
        doc_version: 2,
      }),
    );
    expect(await screen.findByText(/not approved yet/i)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /central definition and bus/i })).getByText('Awaiting approval')).toBeInTheDocument();

    // it can be tried while unapproved…
    await user.click(tryBtn);
    await waitFor(() => expect(reg.applyToBu).toHaveBeenCalledTimes(2));
    for (const call of reg.applyToBu.mock.calls) expect(call.slice(1)).toEqual(['id-diff', 'apply', true]);
    // …but not applied or removed for real
    const apply = screen.getByRole('button', { name: 'Apply to 2 BU(s)' });
    await waitFor(() => expect(screen.getAllByText('Dry-run passed').length).toBe(2));
    expect(apply).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove from 2 BU(s)' })).toBeDisabled();

    // approving keeps the version that was tried: same fingerprint, so the dry-run still counts
    reg.approve.mockResolvedValueOnce(
      entryOf('id-diff', {
        spec: { type: 'view', name: 'v_diff', body: 'SELECT 1 AS n' },
        doc_version: 3,
        hash: 'edited',
        approved: true,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(reg.approve).toHaveBeenCalledWith('id-diff', 3));
    await waitFor(() => expect(apply).toBeEnabled());
  });

  it('hides Approve from a user without db_object.approve', async () => {
    hasPermission.mockImplementation((p: string) => p !== 'db_object.approve');
    reg.get.mockImplementation(async (id: string) => entryOf(id, { approved: false }));
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(screen.getByText(/not approved yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('reloads the definition when someone else saved first', async () => {
    const user = userEvent.setup();
    reg.update.mockRejectedValueOnce(Object.assign(new Error('409'), { response: { status: 409, data: {} } }));
    renderPage();
    await openDiffObject(user);
    await user.type(screen.getByLabelText('sql'), 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(reg.get).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByLabelText('sql')).toHaveValue(DIFF_SQL));
  });

  it('applies by id after confirm — no SQL is sent — then settles the view, reloads history and rescans', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    await user.click(screen.getByRole('button', { name: /try on 2 bu/i }));
    const apply = screen.getByRole('button', { name: 'Apply to 2 BU(s)' });
    await waitFor(() => expect(apply).toBeEnabled());
    reg.applyToBu.mockClear();
    reg.deployLog.mockClear();
    svc.getFingerprints.mockClear();

    await user.click(apply);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(reg.applyToBu).toHaveBeenCalledTimes(2));
    expect(reg.applyToBu.mock.calls.map((c) => c.join('|')).sort()).toEqual([
      'B1|id-diff|apply|false',
      'C1|id-diff|apply|false',
    ]);
    expect(svc.applyPortableDdl).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(reg.importFromBu).toHaveBeenCalledWith('B1', [{ type: 'view', name: 'v_diff', identity_args: '' }]),
    );
    await waitFor(() => expect(reg.deployLog).toHaveBeenCalledWith('id-diff'));
    await waitFor(() => expect(svc.getFingerprints.mock.calls.map((c) => c[0]).sort()).toEqual(['B1', 'C1']));
  });

  it('removes the object from the chosen BUs by id after confirm', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    await user.click(screen.getByRole('button', { name: 'Remove from 2 BU(s)' }));
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(dialog).toHaveTextContent(/drops v_diff for real in: B1, C1/i);
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(reg.applyToBu).toHaveBeenCalledTimes(2));
    for (const call of reg.applyToBu.mock.calls) expect(call.slice(1)).toEqual(['id-diff', 'drop', false]);
    expect(reg.importFromBu).not.toHaveBeenCalled();
  });

  it('shows the rollout history of the definition', async () => {
    reg.deployLog.mockResolvedValue([
      { id: 'l1', doc_version: 2, hash: 'x', bu_code: 'B1', action: 'apply', success: true, duration_ms: 40, created_at: '2026-11-19T04:00:00Z' },
      { id: 'l2', doc_version: 2, hash: 'x', bu_code: 'C1', action: 'apply', success: false, error: 'lock timeout (55P03)', duration_ms: 5100, created_at: '2026-11-19T04:00:01Z' },
    ]);
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(await screen.findByText('Rollout history (2)')).toBeInTheDocument();
    expect(screen.getByText('lock timeout (55P03)')).toBeInTheDocument();
  });

  it('shows the database error per BU and keeps Apply locked when a dry-run fails', async () => {
    const user = userEvent.setup();
    reg.applyToBu.mockImplementation(async (code, _id, _action, dryRun) => {
      if (code === 'C1') {
        throw Object.assign(new Error('Request failed with status code 400'), {
          response: { status: 400, data: { message: 'Failed to apply db object: relation "tb_x" does not exist (42P01)' } },
        });
      }
      return { bu_code: code, schema: code, dry_run: dryRun, statements: 1, duration_ms: 3 };
    });
    renderPage();
    await openDiffObject(user);
    await user.click(screen.getByRole('button', { name: /try on 2 bu/i }));
    expect(await screen.findByText(/relation "tb_x" does not exist/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply to 2 BU(s)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Failed only (1)' })).toBeInTheDocument();
  });

  it('adds new definitions from a migration file: reads it in the chosen BU, adds only on confirm', async () => {
    const user = userEvent.setup();
    const found = [
      { type: 'view', name: 'v_new', identity_args: '', hash: 'n', definition: 'CREATE OR REPLACE VIEW "v_new" AS\nSELECT 1;\n' },
      { type: 'view', name: 'v_same', identity_args: '', hash: 'h1', definition: '' },
      { type: 'view', name: 'v_diff', identity_args: '', hash: 'zz', definition: '' },
    ] as const;
    reg.uploadFile.mockImplementation(async ({ dryRun }) => ({
      bu_code: 'B1',
      dry_run: dryRun,
      objects: [
        { ...found[0], status: dryRun ? 'new' : 'created', id: dryRun ? null : 'id-new' },
        { ...found[1], status: 'same', id: 'id-same' },
        { ...found[2], status: 'differs', id: 'id-diff' },
      ],
      not_stored: ['DROP VIEW IF EXISTS v_new'],
    }));
    renderPage();
    await screen.findByRole('button', { name: /v_diff/ });
    await user.click(screen.getByRole('button', { name: /add from a migration file/i }));
    const panel = within(screen.getByRole('region', { name: /add from a migration file/i }));
    const read = panel.getByRole('button', { name: 'Read the file' });
    expect(read).toBeDisabled();

    const sql = 'DROP VIEW IF EXISTS v_new;\nCREATE VIEW v_new AS SELECT 1;';
    await user.upload(panel.getByLabelText('Migration file (.sql)'), new File([sql], '178_v_new.up.sql', { type: 'text/plain' }));
    await user.selectOptions(panel.getByLabelText('Try it in'), 'B1');
    await waitFor(() => expect(read).toBeEnabled());
    await user.click(read);
    await waitFor(() =>
      expect(reg.uploadFile).toHaveBeenCalledWith({ buCode: 'B1', sqlText: sql, fileName: '178_v_new.up.sql', dryRun: true }),
    );
    // what the file makes, against the registry — nothing is written by reading
    expect(await panel.findByText('New')).toBeInTheDocument();
    expect(panel.getByText('Already there, same')).toBeInTheDocument();
    expect(panel.getByText('Already there, differs')).toBeInTheDocument();
    expect(panel.getByText(/not replaced — edit it on its own page/i)).toBeInTheDocument();
    expect(panel.getByText('Statements run in the trial but not kept (1)')).toBeInTheDocument();
    expect(reg.uploadFile).toHaveBeenCalledTimes(1);
    expect(reg.applyToBu).not.toHaveBeenCalled();

    await user.click(panel.getByRole('button', { name: 'Add 1 object(s)' }));
    await waitFor(() => expect(reg.uploadFile).toHaveBeenCalledTimes(2));
    expect(reg.uploadFile.mock.calls[1][0]).toMatchObject({ buCode: 'B1', dryRun: false });
    await waitFor(() => expect(reg.list).toHaveBeenCalledTimes(2));
    expect(reg.applyToBu).not.toHaveBeenCalled();
  });

  it('refuses a .down.sql file before sending anything', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('button', { name: /v_diff/ });
    await user.click(screen.getByRole('button', { name: /add from a migration file/i }));
    const panel = within(screen.getByRole('region', { name: /add from a migration file/i }));
    await user.upload(panel.getByLabelText('Migration file (.sql)'), new File(['DROP VIEW v_new;'], '178_v_new.down.sql', { type: 'text/plain' }));
    expect(await panel.findByRole('alert')).toHaveTextContent(/pick the \.up\.sql file/i);
    expect(panel.getByRole('button', { name: 'Read the file' })).toBeDisabled();
    expect(reg.uploadFile).not.toHaveBeenCalled();
  });

  it('asks for a re-import when a definition has no structured form, and locks it', async () => {
    reg.get.mockImplementation(async (id: string) => entryOf(id, { spec: null, has_spec: false }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /v_diff/ }));
    expect((await screen.findAllByText(/import it again from a bu/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /try on 2 bu/i })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('imports objects that only BUs hold, from the BU holding the most', async () => {
    const user = userEvent.setup();
    renderPage();
    const tiles = await screen.findByRole('group', { name: /filter objects by status/i });
    await waitFor(() => expect(within(tiles).getByRole('button', { name: /to import from a bu/i })).toHaveTextContent('1'));
    await user.click(within(tiles).getByRole('button', { name: /to import from a bu/i }));
    const panel = within(screen.getByRole('region', { name: /import from a bu/i }));
    expect(panel.getByText('v_loose')).toBeInTheDocument();
    await user.click(panel.getByRole('button', { name: 'Import 1 object(s)' }));
    await waitFor(() =>
      expect(reg.importFromBu).toHaveBeenCalledWith('A1', [{ type: 'view', name: 'v_loose', identity_args: '' }]),
    );
    await waitFor(() => expect(reg.list).toHaveBeenCalledTimes(2));
  });

  it('offers to import again the definitions saved before structured definitions', async () => {
    const user = userEvent.setup();
    reg.list.mockResolvedValue(REGISTRY.map((r) => ({ ...r, has_spec: false, approved: false })));
    renderPage();
    const banner = await screen.findByText(/2 central definition\(s\) were saved before structured definitions/i);
    await user.click(within(banner.parentElement as HTMLElement).getByRole('button', { name: /import again from a bu/i }));
    const panel = within(screen.getByRole('region', { name: /import from a bu/i }));
    expect(panel.getAllByText('Import again')).toHaveLength(2);
    // A1 holds both old rows plus v_loose, so it is the BU offered first
    await user.click(panel.getByRole('button', { name: 'Import 3 object(s)' }));
    await waitFor(() => expect(reg.importFromBu).toHaveBeenCalledTimes(1));
    expect(reg.importFromBu.mock.calls[0][0]).toBe('A1');
    expect(reg.importFromBu.mock.calls[0][1]?.map((o) => o.name).sort()).toEqual(['v_diff', 'v_loose', 'v_same']);
  });

  it('opens on the import panel while the central store is empty', async () => {
    reg.list.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByRole('region', { name: /import from a bu/i })).toBeInTheDocument();
    expect(screen.getByText(/no central definitions yet/i)).toBeInTheDocument();
  });

  it('gives a user without db_object.manage a read-only definition, but still lets them apply it', async () => {
    hasPermission.mockImplementation((p: string) => p !== 'db_object.manage');
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(screen.getByLabelText('sql')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: /add from a migration file/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove from central store/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try on 2 bu/i })).toBeEnabled();
  });

  it('hides dry-run and apply from a user without sql_workbench.manage', async () => {
    hasPermission.mockImplementation((p: string) => p !== 'sql_workbench.manage');
    const user = userEvent.setup();
    renderPage();
    await openDiffObject(user);
    expect(screen.queryByRole('button', { name: /try on/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /apply to/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Apply to B1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  describe('activity log', () => {
    const entry = (over: Record<string, unknown>) => ({
      id: 'e',
      action: 'other',
      operation: 'apply',
      object: 'view:v_diff()',
      db_object_id: 'id-diff',
      description: '',
      bu_code: null,
      file_name: null,
      success: null,
      error: null,
      duration_ms: null,
      doc_version: null,
      has_code: false,
      actor: { id: 'u1', name: 'ann' },
      ip_address: '10.0.0.9',
      created_at: '2026-11-19T10:00:00Z',
      ...over,
    });

    it('shows what was done to the definition — what, where, the result, who and from where', async () => {
      const user = userEvent.setup();
      reg.activity.mockResolvedValue([
        entry({ id: 'e1', operation: 'update', action: 'update', doc_version: 3, has_code: true }),
        entry({ id: 'e2', operation: 'apply', bu_code: 'B1', success: false, error: 'relation "tb_x" does not exist' }),
        entry({ id: 'e3', operation: 'upload_add', action: 'create', file_name: '179_v_diff.up.sql', actor: null, ip_address: null }),
      ] as never);
      renderPage();
      await openDiffObject(user);
      await waitFor(() => expect(reg.activity).toHaveBeenCalledWith('id-diff'));
      await user.click(await screen.findByText('Activity (3)'));
      const list = within(screen.getByText('Activity (3)').closest('details') as HTMLElement);
      expect(list.getByText('Edited')).toBeInTheDocument();
      expect(list.getByText('version 3')).toBeInTheDocument();
      expect(list.getByText('Applied')).toBeInTheDocument();
      expect(list.getByText('B1')).toBeInTheDocument();
      expect(list.getByText('Failed')).toBeInTheDocument();
      expect(list.getByText('relation "tb_x" does not exist')).toBeInTheDocument();
      expect(list.getByText('Added from a file')).toBeInTheDocument();
      expect(list.getByText('179_v_diff.up.sql')).toBeInTheDocument();
      expect(list.getAllByText('ann · 10.0.0.9')).toHaveLength(2);
      expect(list.getByText('Unknown user')).toBeInTheDocument();
      // only the entry that kept code offers it
      expect(list.getAllByRole('button', { name: 'Show code' })).toHaveLength(1);
    });

    it('opens the code before and after an entry', async () => {
      const user = userEvent.setup();
      reg.activity.mockResolvedValue([entry({ id: 'e1', operation: 'update', action: 'update', has_code: true })] as never);
      reg.activityDetail.mockResolvedValue({
        ...entry({ id: 'e1', operation: 'update', has_code: true }),
        before_ddl: 'CREATE OR REPLACE VIEW "v_diff" AS\nSELECT 1;\n',
        after_ddl: 'CREATE OR REPLACE VIEW "v_diff" AS\nSELECT 2;\n',
      } as never);
      renderPage();
      await openDiffObject(user);
      await user.click(await screen.findByText('Activity (1)'));
      await user.click(screen.getByRole('button', { name: 'Show code' }));
      await waitFor(() => expect(reg.activityDetail).toHaveBeenCalledWith('e1'));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByText('Before')).toBeInTheDocument();
      expect(dialog.getByText('After')).toBeInTheDocument();
      expect(dialog.getByLabelText('bu side')).toHaveTextContent('SELECT 1;');
      expect(dialog.getByLabelText('central side')).toHaveTextContent('SELECT 2;');
    });

    it('reloads the activity after a save, so the edit shows up', async () => {
      const user = userEvent.setup();
      renderPage();
      await openDiffObject(user);
      await waitFor(() => expect(reg.activity).toHaveBeenCalledTimes(1));
      await user.type(screen.getByLabelText('sql'), ' ');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(reg.update).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(reg.activity.mock.calls.length).toBeGreaterThanOrEqual(2));
    });

    it('lists everything done on the page from the header, removed objects included, and pages on', async () => {
      const user = userEvent.setup();
      reg.activityRecent
        .mockResolvedValueOnce({
          data: [
            entry({ id: 'p1', operation: 'remove', action: 'delete', object: 'view:v_gone()', db_object_id: 'gone' }),
            entry({ id: 'p2', operation: 'upload_read', action: 'upload', object: null, db_object_id: null, file_name: 'x.up.sql', bu_code: 'A1' }),
          ],
          paginate: { page: 1, perpage: 50, total: 3 },
        } as never)
        .mockResolvedValueOnce({
          data: [entry({ id: 'p3', operation: 'dry_run_drop', object: 'function:f_x(p integer)', bu_code: 'C1', success: true })],
          paginate: { page: 2, perpage: 50, total: 3 },
        } as never);
      renderPage();
      await screen.findByRole('button', { name: /v_diff/ });
      await user.click(screen.getByRole('button', { name: 'Activity log' }));
      const sheet = within(await screen.findByRole('dialog'));
      expect(await sheet.findByText('Removed from the central store')).toBeInTheDocument();
      expect(sheet.getByText('v_gone')).toBeInTheDocument();
      expect(sheet.getByText('Read a file')).toBeInTheDocument();
      expect(sheet.getByText('x.up.sql')).toBeInTheDocument();
      await user.click(sheet.getByRole('button', { name: 'Load more (2 of 3)' }));
      expect(await sheet.findByText('Tried drop')).toBeInTheDocument();
      expect(sheet.getByText('f_x(p integer)')).toBeInTheDocument();
      expect(reg.activityRecent).toHaveBeenNthCalledWith(2, 2, 50);
      expect(sheet.queryByRole('button', { name: /load more/i })).toBeNull();
    });
  });
});
