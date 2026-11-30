/**
 * Development-only diagnostics. Self-contained (no app imports, no import.meta.env) so the
 * engine also runs in Node inside report-render.
 */
export const devLog = (label: string, err: unknown): void => {
  if (process.env.NODE_ENV === "development") console.error(label, err);
};
