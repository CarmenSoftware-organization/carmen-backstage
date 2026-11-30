import { parseBuList } from '../pages/reportTemplates/buScope';

/**
 * Whether a report template's BU scope lets `buCode` use it — the allow/deny part of micro-report's
 * TemplateAvailability: deny wins, empty allow = every BU, codes compare trimmed + upper-cased.
 * No `buCode` means no filtering.
 */
export function templateAvailableForBu(
  t: { allow_business_unit?: unknown; deny_business_unit?: unknown },
  buCode: string,
): boolean {
  const bu = buCode.trim().toUpperCase();
  if (!bu) return true;
  const has = (list: string[]) => list.some((c) => c.trim().toUpperCase() === bu);
  if (has(parseBuList(t.deny_business_unit))) return false;
  const allow = parseBuList(t.allow_business_unit);
  return allow.length === 0 || has(allow);
}
