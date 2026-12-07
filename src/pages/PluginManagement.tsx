import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Puzzle, Upload } from 'lucide-react';
import Layout from '../components/Layout';
import { PageHeader } from '../components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { DevDebugSheet } from '../components/ui/dev-debug-sheet';
import { ListEmptyState } from '../components/ListEmptyState';
import { useI18n } from '../hooks/useI18n';
import pluginService, { type InstalledPlugin } from '../services/pluginService';
import { installedPlugins, pluginLoadFailures } from '../plugins/registry';
import { getErrorDetail } from '../utils/errorParser';
import { isVersionConflict, notifyVersionConflict } from '../utils/docVersion';

const fmt = (v?: string) => {
  if (!v) return '-';
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

type PendingAction = { kind: 'deactivate' | 'delete'; plugin: InstalledPlugin } | null;

const RUNTIME_MODE = import.meta.env.REACT_APP_PLUGIN_MODE === 'runtime';

/**
 * หน้า Plugins แบบ WordPress — อัปโหลด zip ที่เซ็นแล้ว เปิด/ปิด และลบ plugin (super admin เท่านั้น)
 * WordPress-style Plugins page: upload a signed zip, turn plugins on/off, delete them. Super admin only.
 *
 * การเปลี่ยนแปลงมีผลตอนบูตครั้งถัดไป: registry ถูกปิดรับหลังบูต (route/เมนู/คำแปลต้องคงที่ระหว่างใช้งาน)
 * Changes apply on the next boot: the registry is sealed after boot so routes, menus and strings stay
 * stable while the app runs. Hence the "reload" action on every change.
 *
 * หน้านี้ไม่มี feature flag และไม่อยู่ใน plugin โดยเจตนา — มันคือทางเดียวที่จะเปิด plugin กลับ
 * Deliberately core and ungated: it is the only way to turn a plugin back on.
 */
const PluginManagement: React.FC = () => {
  const { t } = useI18n();
  const [plugins, setPlugins] = useState<InstalledPlugin[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // สิ่งที่โหลดจริงในรอบนี้ เทียบกับสถานะที่ backend บอก · What this session actually loaded
  const loadedVersions = useMemo(
    () => new Map(installedPlugins().map((p) => [p.id, p.version])),
    [],
  );
  const failures = pluginLoadFailures();
  const failedIds = useMemo(() => new Set(failures.map((f) => f.id)), [failures]);

  const fetchPlugins = useCallback(async () => {
    try {
      const rows = await pluginService.getAll();
      setPlugins([...rows].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      toast.error(getErrorDetail(err, t) || t('pages.plugins.actionFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void fetchPlugins();
  }, [fetchPlugins]);

  const reloadAction = { label: t('pages.plugins.reload'), onClick: () => window.location.reload() };

  const handleUpload = async (file: File): Promise<void> => {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.error(t('pages.plugins.notZip'));
      return;
    }
    setUploading(true);
    try {
      const saved = await pluginService.upload(file);
      const upgraded = plugins.some((p) => p.id === saved.id);
      toast.success(
        t(upgraded ? 'pages.plugins.upgraded' : 'pages.plugins.uploaded', { name: saved.name, version: saved.version }),
        upgraded && saved.status === 'active' ? { action: reloadAction } : undefined,
      );
      await fetchPlugins();
    } catch (err) {
      toast.error(getErrorDetail(err, t) || t('pages.plugins.uploadFailed'));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const setStatus = async (plugin: InstalledPlugin, status: 'active' | 'inactive'): Promise<void> => {
    setBusyId(plugin.id);
    try {
      await pluginService.setStatus(plugin.id, status, plugin.doc_version);
      toast.success(t(status === 'active' ? 'pages.plugins.activated' : 'pages.plugins.deactivated', { name: plugin.name }), {
        action: reloadAction,
      });
    } catch (err) {
      if (isVersionConflict(err)) notifyVersionConflict(t);
      else toast.error(getErrorDetail(err, t) || t('pages.plugins.actionFailed'));
    } finally {
      setBusyId(null);
      await fetchPlugins();
    }
  };

  const remove = async (plugin: InstalledPlugin): Promise<void> => {
    setBusyId(plugin.id);
    try {
      await pluginService.remove(plugin.id);
      toast.success(t('pages.plugins.deleted', { name: plugin.name }));
    } catch (err) {
      toast.error(getErrorDetail(err, t) || t('pages.plugins.actionFailed'));
    } finally {
      setBusyId(null);
      await fetchPlugins();
    }
  };

  const loadState = (p: InstalledPlugin): { label: string; variant: 'success' | 'secondary' | 'destructive' | 'warning' } | null => {
    if (!RUNTIME_MODE || p.status !== 'active') return null;
    if (failedIds.has(p.id)) return { label: t('pages.plugins.status.failed'), variant: 'destructive' };
    if (loadedVersions.get(p.id) === p.version) return { label: t('pages.plugins.status.loaded'), variant: 'secondary' };
    return { label: t('pages.plugins.status.notLoaded'), variant: 'warning' };
  };

  return (
    <Layout>
      <div className="space-y-4 sm:space-y-6">
        <PageHeader
          title={t('pages.plugins.title')}
          subtitle={t('pages.plugins.subtitle')}
          actions={
            <>
              <input
                ref={fileInput}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                aria-label={t('pages.plugins.upload')}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload(file);
                }}
              />
              <Button onClick={() => fileInput.current?.click()} disabled={uploading}>
                <Upload className="mr-2 h-4 w-4" />
                {uploading ? t('pages.plugins.uploading') : t('pages.plugins.upload')}
              </Button>
            </>
          }
        />

        <p className="text-sm text-muted-foreground">{t('pages.plugins.uploadHint')}</p>

        {!RUNTIME_MODE && (
          <div role="note" className="rounded-md border border-info/40 bg-info/10 px-4 py-3 text-sm">
            {t('pages.plugins.bundledMode')}
          </div>
        )}

        {failures.length > 0 && (
          <Card className="border-destructive/50">
            <CardHeader>
              <CardTitle className="text-base">{t('pages.plugins.failures.title')}</CardTitle>
              <p className="text-sm text-muted-foreground">{t('pages.plugins.failures.description')}</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {failures.map((f) => (
                <div key={`${f.id}@${f.version ?? ''}`} className="text-sm">
                  <span className="font-mono">{f.id}{f.version ? `@${f.version}` : ''}</span>
                  <span className="text-muted-foreground"> — {f.reason}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : plugins.length === 0 ? (
              <ListEmptyState
                searchTerm=""
                activeFilterCount={0}
                icon={Puzzle}
                emptyTitle={t('pages.plugins.empty')}
                emptyDescription={t('pages.plugins.uploadHint')}
              />
            ) : (
              <ul className="divide-y">
                {plugins.map((p) => {
                  const state = loadState(p);
                  const busy = busyId === p.id;
                  return (
                    <li key={p.id} className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{p.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">{p.id}</span>
                          <Badge variant="outline">v{p.version}</Badge>
                          <Badge variant={p.status === 'active' ? 'success' : 'secondary'}>
                            {t(p.status === 'active' ? 'pages.plugins.status.active' : 'pages.plugins.status.inactive')}
                          </Badge>
                          {state && <Badge variant={state.variant}>{state.label}</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t('pages.plugins.needsHost', { range: p.requires?.host ?? '*' })}
                          {' · '}
                          {t('pages.plugins.sharedModules', { count: p.requires?.shared?.length ?? 0 })}
                          {p.updated_at ? ` · ${t('pages.plugins.columns.updated')} ${fmt(p.updated_at)}` : ''}
                          {p.updated_by_name ? ` · ${p.updated_by_name}` : ''}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {p.status === 'active' ? (
                          <Button variant="outline" size="sm" disabled={busy} onClick={() => setPending({ kind: 'deactivate', plugin: p })}>
                            {t('pages.plugins.deactivate')}
                          </Button>
                        ) : (
                          <Button size="sm" disabled={busy} onClick={() => void setStatus(p, 'active')}>
                            {t('pages.plugins.activate')}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy || p.status === 'active'}
                          title={p.status === 'active' ? t('pages.plugins.deleteOnlyInactive') : undefined}
                          onClick={() => setPending({ kind: 'delete', plugin: p })}
                        >
                          {t('pages.plugins.delete')}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <ConfirmDialog
          open={pending !== null}
          onOpenChange={(open) => {
            if (!open) setPending(null);
          }}
          title={
            pending
              ? t(pending.kind === 'delete' ? 'pages.plugins.confirmDeleteTitle' : 'pages.plugins.confirmDeactivateTitle', { name: pending.plugin.name })
              : ''
          }
          description={
            pending ? t(pending.kind === 'delete' ? 'pages.plugins.confirmDeleteBody' : 'pages.plugins.confirmDeactivateBody') : ''
          }
          confirmText={pending ? t(pending.kind === 'delete' ? 'pages.plugins.delete' : 'pages.plugins.deactivate') : undefined}
          confirmVariant="destructive"
          onConfirm={() => {
            const action = pending;
            setPending(null);
            if (!action) return;
            if (action.kind === 'delete') void remove(action.plugin);
            else void setStatus(action.plugin, 'inactive');
          }}
        />

        <DevDebugSheet
          title={t('pages.plugins.title')}
          endpoint="/api-system/plugins"
          tabs={[
            { key: 'installed', label: 'installed (API)', data: plugins },
            { key: 'loaded', label: 'loaded (this session)', data: installedPlugins().map((p) => ({ id: p.id, version: p.version })) },
            { key: 'failures', label: 'failures', data: failures },
            { key: 'mode', label: 'mode', data: { mode: RUNTIME_MODE ? 'runtime' : 'bundled', host: import.meta.env.REACT_APP_HOST_VERSION } },
          ]}
        />
      </div>
    </Layout>
  );
};

export default PluginManagement;
