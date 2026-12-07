import React from 'react';
import { BusinessUnitMultiSelect } from '../../../../components/BusinessUnitMultiSelect';
import { useI18n } from '../../../../hooks/useI18n';
import type { BuScope, BuScopeMode } from './buScope';

interface BuScopeFieldProps {
  value: BuScope;
  onChange: (next: BuScope) => void;
  editing: boolean;
  isForm: boolean;
  /** เดิมมีทั้ง allow และ deny — แสดงหมายเหตุว่าถูกรวมเป็นรายการเดียว */
  simplified: boolean;
  error?: string;
  onOpenChange?: (open: boolean) => void;
}

const MODES: BuScopeMode[] = ['all', 'only', 'except'];

// ค่าโหมดอ่านไม่มีกรอบ (กรอบ = พิมพ์ได้) — ตาม Form Field Pattern ใน src/pages/CLAUDE.md
function ReadValue({ children }: { children: React.ReactNode }) {
  return <div className="text-sm font-medium">{children}</div>;
}

export function BuScopeField({
  value, onChange, editing, isForm, simplified, error, onOpenChange,
}: BuScopeFieldProps) {
  const { t } = useI18n();
  const modeLabel = (m: BuScopeMode) =>
    m === 'all'
      ? t('pages.reportTemplates.buScopeModeAll')
      : m === 'only'
        ? t('pages.reportTemplates.buScopeModeOnly')
        : t('pages.reportTemplates.buScopeModeExcept');

  // form = เอกสารพิมพ์ ใช้ได้ทุก BU เสมอ (micro-report ข้ามการตรวจ)
  if (isForm) return <ReadValue>{t('pages.reportTemplates.allowPlaceholderForm')}</ReadValue>;

  const note = simplified ? (
    <p className="text-xs text-muted-foreground">{t('pages.reportTemplates.buScopeSimplified')}</p>
  ) : null;

  if (!editing) {
    if (value.mode === 'all') return <ReadValue>{t('pages.reportTemplates.allBusinessUnits')}</ReadValue>;
    return (
      <div className="space-y-2">
        <ReadValue>{modeLabel(value.mode)}</ReadValue>
        {note}
        <BusinessUnitMultiSelect keyBy="code" value={value.codes} onChange={() => {}} disabled />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <legend className="sr-only">{t('pages.reportTemplates.buScope')}</legend>
        {MODES.map((m) => (
          <label key={m} className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="bu_scope_mode"
              value={m}
              checked={value.mode === m}
              onChange={() => onChange({ ...value, mode: m })}
            />
            {modeLabel(m)}
          </label>
        ))}
      </fieldset>
      {note}
      {value.mode !== 'all' && (
        <div className={error ? 'rounded-md ring-1 ring-destructive' : undefined}>
          <BusinessUnitMultiSelect
            keyBy="code"
            value={value.codes}
            onChange={(codes) => onChange({ ...value, codes })}
            onOpenChange={onOpenChange}
          />
        </div>
      )}
      {error && <p className="text-xs text-destructive-ink">{error}</p>}
    </div>
  );
}
