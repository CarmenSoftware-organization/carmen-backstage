import React from 'react';
import { Plus } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { useI18n } from '../../../../hooks/useI18n';
import { useTypeahead } from '../../../../components/typeahead/useTypeahead';
import { TypeaheadStatus } from '../../../../components/typeahead/TypeaheadStatus';
import type { ReportGroupOption } from './useReportGroups';

interface ReportGroupComboboxProps {
  id: string;
  value: string;
  onChange: (v: string) => void;
  groups: ReportGroupOption[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  invalid?: boolean;
  placeholder?: string;
  onOpenChange?: (open: boolean) => void;
}

type Row = { kind: 'group'; g: ReportGroupOption } | { kind: 'add'; name: string };
const rowKey = (r: Row) => (r.kind === 'group' ? `g:${r.g.name}` : `add:${r.name}`);

/**
 * report_group ของ list template — เลือกกลุ่มที่มีอยู่หรือเพิ่มใหม่
 * ข้อความที่พิมพ์คือค่าเลย (ไม่ทิ้งตอน blur) · ตรงกับกลุ่มเดิมแบบไม่สนตัวพิมพ์ → ใช้ตัวสะกดเดิม
 * กัน `inventory` เกิดคู่กับ `Inventory`
 */
export function ReportGroupCombobox({
  id, value, onChange, groups, loading, error, onRetry, invalid = false, placeholder, onOpenChange,
}: ReportGroupComboboxProps) {
  const { t } = useI18n();
  const typed = value.trim();
  const lower = typed.toLowerCase();
  const exact = groups.find((g) => g.name.toLowerCase() === lower) ?? null;
  const matches = lower ? groups.filter((g) => g.name.toLowerCase().includes(lower)) : groups;
  const rows: Row[] = [
    ...matches.map((g): Row => ({ kind: 'group', g })),
    ...(typed && !exact ? [{ kind: 'add', name: typed } as Row] : []),
  ];

  // ตรงกับกลุ่มเดิม (ไม่สนตัวพิมพ์) → ใช้ตัวสะกดของกลุ่มนั้น
  const snap = () => {
    if (exact && exact.name !== value) onChange(exact.name);
    else if (typed !== value) onChange(typed);
  };

  const ta = useTypeahead<Row>({
    items: rows,
    getKey: rowKey,
    onPick: (r) => onChange(r.kind === 'group' ? r.g.name : r.name),
    onOpenChange,
  });

  return (
    <div {...ta.getWrapperProps({ className: 'relative min-w-0' })}>
      <input
        {...ta.getInputProps({ onBlur: snap })}
        id={id}
        name="report_group"
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          ta.setOpen(true);
        }}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        required
        className={cn(
          'flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring',
          invalid ? 'border-destructive' : 'border-input',
        )}
      />
      {error && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t('pages.reportTemplates.reportGroupLoadFailed')}{' '}
          <button type="button" onClick={onRetry} className="underline hover:text-foreground">
            {t('pages.reportTemplates.reportGroupRetry')}
          </button>
        </p>
      )}
      {ta.open && (rows.length > 0 || loading) && (
        <div
          {...ta.listProps}
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-input bg-popover shadow-md"
        >
          {rows.map((r, i) => (
            <React.Fragment key={rowKey(r)}>
              {r.kind === 'add' && matches.length > 0 && <div role="presentation" className="border-t" />}
              <button
                type="button"
                {...ta.getOptionProps(r, i)}
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground data-[active]:bg-accent data-[active]:text-accent-foreground"
              >
                {r.kind === 'group' ? (
                  <>
                    <span className="truncate">{r.g.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t('pages.reportTemplates.reportGroupTemplateCount', { count: r.g.count })}
                    </span>
                  </>
                ) : (
                  <span className="flex min-w-0 items-center gap-2">
                    <Plus className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t('pages.reportTemplates.reportGroupAddNew', { name: r.name })}</span>
                  </span>
                )}
              </button>
            </React.Fragment>
          ))}
          {loading && (
            <TypeaheadStatus loading empty={false} searchingLabel={t('common.busy.loading')} emptyLabel="" />
          )}
        </div>
      )}
    </div>
  );
}
