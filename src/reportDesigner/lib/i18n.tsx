import { createContext, useContext, type ReactNode } from "react";
import type { Dict } from "../i18n/en";
import { getDict, setCurrentLocale, type Locale } from "../i18n/locale";

const LocaleContext = createContext<Locale>("en");
const SetLocaleContext = createContext<((l: Locale) => void) | undefined>(undefined);

/** Sets the shared current locale during render so `getT()` in shared code matches. Never touches storage or `<html>`. */
export function LocaleProvider({
  locale,
  onLocaleChange,
  children,
}: {
  locale: Locale;
  onLocaleChange?: (l: Locale) => void;
  children: ReactNode;
}) {
  setCurrentLocale(locale);
  return (
    <LocaleContext.Provider value={locale}>
      <SetLocaleContext.Provider value={onLocaleChange}>{children}</SetLocaleContext.Provider>
    </LocaleContext.Provider>
  );
}

/** Locale setter when the provider was given `onLocaleChange`; undefined when the host owns the locale. */
export function useSetLocale(): ((l: Locale) => void) | undefined {
  return useContext(SetLocaleContext);
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

// Components use useT() (per-instance locale); getT()/setCurrentLocale stay module-global for shared non-component code.
export function useT(): Dict {
  return getDict(useLocale());
}
