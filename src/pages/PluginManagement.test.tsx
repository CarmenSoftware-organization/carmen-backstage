import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import PluginManagement from './PluginManagement';
import pluginService from '../services/pluginService';

vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../services/pluginService', () => ({
  default: { getAll: vi.fn(), upload: vi.fn(), setStatus: vi.fn(), remove: vi.fn() },
}));

const svc = pluginService as unknown as Record<'getAll' | 'upload' | 'setStatus' | 'remove', ReturnType<typeof vi.fn>>;

const row = (over: Record<string, unknown>) => ({
  id: 'analytics', name: 'Analytics', slug: 'analytics', version: '1.0.0', status: 'active',
  base_url: '/api-system/plugins/files/analytics/1.0.0/', entry: 'plugin.js', css: [],
  requires: { host: '>=1.2.0 <2.0.0', shared: ['npm/react', 'core/components/Layout'] },
  doc_version: 3, updated_at: '2026-12-07T10:00:00Z',
  ...over,
});

const renderPage = () => render(<MemoryRouter><PluginManagement /></MemoryRouter>);

describe('PluginManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getAll.mockResolvedValue([
      row({}),
      row({ id: 'ai_purchase_request_price_finder', name: 'AI Providers', slug: 'ai-providers', status: 'inactive', doc_version: 1 }),
    ]);
    svc.setStatus.mockResolvedValue({});
    svc.remove.mockResolvedValue(undefined);
  });

  it('lists installed plugins sorted by name with status and host range', async () => {
    renderPage();
    const items = await screen.findAllByRole('listitem');
    expect(items.map((li) => within(li).getByText(/^(AI Providers|Analytics)$/).textContent)).toEqual(['AI Providers', 'Analytics']);
    expect(within(items[1]).getByText('Active')).toBeInTheDocument();
    expect(within(items[0]).getByText('Inactive')).toBeInTheDocument();
    expect(within(items[1]).getByText(/Needs host >=1\.2\.0 <2\.0\.0/)).toBeInTheDocument();
    expect(within(items[1]).getByText(/2 host modules/)).toBeInTheDocument();
  });

  it('turns an inactive plugin on with its doc_version', async () => {
    renderPage();
    const items = await screen.findAllByRole('listitem');
    await userEvent.click(within(items[0]).getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(svc.setStatus).toHaveBeenCalledWith('ai_purchase_request_price_finder', 'active', 1));
  });

  it('asks before turning a plugin off', async () => {
    renderPage();
    const items = await screen.findAllByRole('listitem');
    await userEvent.click(within(items[1]).getByRole('button', { name: 'Turn off' }));
    expect(svc.setStatus).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(svc.setStatus).toHaveBeenCalledWith('analytics', 'inactive', 3));
  });

  it('only lets an inactive plugin be deleted', async () => {
    renderPage();
    const items = await screen.findAllByRole('listitem');
    expect(within(items[1]).getByRole('button', { name: 'Delete' })).toBeDisabled();
    await userEvent.click(within(items[0]).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete AI Providers?')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(svc.remove).toHaveBeenCalledWith('ai_purchase_request_price_finder'));
  });

  it('uploads a zip and rejects other files', async () => {
    svc.upload.mockResolvedValue(row({ id: 'scheduling', name: 'Scheduling', version: '1.1.0', status: 'inactive' }));
    renderPage();
    await screen.findAllByRole('listitem');
    const input = screen.getByLabelText('Upload plugin', { selector: 'input' });
    await userEvent.upload(input, new File(['x'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
    expect(svc.upload).not.toHaveBeenCalled();
    const zip = new File(['PK'], 'carmen-backstage-plugin-scheduling-1.1.0.zip', { type: 'application/zip' });
    await userEvent.upload(input, zip);
    await waitFor(() => expect(svc.upload).toHaveBeenCalledWith(zip));
    await waitFor(() => expect(svc.getAll).toHaveBeenCalledTimes(2));
  });

  it('explains that a bundled build does not load uploaded plugins', async () => {
    renderPage();
    expect(await screen.findByRole('note')).toHaveTextContent(/bundled mode/);
  });
});
