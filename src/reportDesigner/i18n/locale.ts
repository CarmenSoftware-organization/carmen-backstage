/**
 * Framework-neutral current locale: plain TS, no Vue, no storage. The Vue
 * (`index.ts`) and React layers keep this in sync with their own state.
 */
import { en, type Dict } from "./en";
import { th } from "./th";

export type Locale = "en" | "th";

const dicts: Record<Locale, Dict> = { en, th };
let current: Locale = "en";

export function setCurrentLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** Dictionary for an explicit locale (falls back to en). */
export function getDict(locale: Locale): Dict {
  return dicts[locale] ?? en;
}

/** Current-locale dictionary for code that is not a component. */
export function getT(): Dict {
  return dicts[current] ?? en;
}
