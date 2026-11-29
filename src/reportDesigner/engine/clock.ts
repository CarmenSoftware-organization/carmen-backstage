/**
 * The render clock: "now" and the time zone that NOW(), [Date] and date formats see.
 *
 * The engine reads the clock through the platform (`new Date()`, local-time getters), exactly as
 * the renderer the goldens were frozen from did. `withRenderClock` pins both for one synchronous
 * call, so a server render is reproducible (`report-render --now --tz`) and matches the browser:
 *   - now: `new Date()` / `Date.now()` return the given instant; every other Date form is untouched.
 *   - timeZone: applied through `process.env.TZ` where a process exists (Node, Bun). A browser
 *     cannot switch zones, so there the page's own zone is used.
 */
export interface RenderClock {
  /** ISO 8601 instant; omitted = the real clock. */
  now?: string;
  /** IANA zone; omitted = the platform's zone. */
  timeZone?: string;
}

type ProcessLike = { env: Record<string, string | undefined> };
const proc = (globalThis as { process?: ProcessLike }).process;

export function withRenderClock<T>(clock: RenderClock, fn: () => T): T {
  const RealDate = globalThis.Date;
  const prevTz = proc?.env.TZ;
  if (clock.now !== undefined) {
    const frozen = RealDate.parse(clock.now);
    if (Number.isNaN(frozen)) throw new Error(`invalid now: ${clock.now}`);
    class FrozenDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(frozen);
        else super(...(args as [string | number | Date]));
      }
      static now(): number {
        return frozen;
      }
    }
    globalThis.Date = FrozenDate as unknown as DateConstructor;
  }
  if (clock.timeZone !== undefined && proc) {
    new Intl.DateTimeFormat("en", { timeZone: clock.timeZone }); // throws RangeError on an unknown zone
    proc.env.TZ = clock.timeZone;
  }
  try {
    return fn();
  } finally {
    globalThis.Date = RealDate;
    if (clock.timeZone !== undefined && proc) {
      if (prevTz === undefined) delete proc.env.TZ;
      else proc.env.TZ = prevTz;
    }
  }
}
