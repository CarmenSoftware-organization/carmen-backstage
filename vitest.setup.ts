import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { registerBundledCatalogs } from './src/plugins/bundledCatalogs';

// คำแปลของทุก plugin (ข้อมูลล้วน) — manifest ไม่ลงที่นี่ เพราะมันลาก service เข้ามาก่อน `vi.mock` ของแต่ละ test
// test ที่ต้องการ route/เมนู/สวิตช์ฟีเจอร์ของ plugin ให้ import './src/plugins/testing/withBundledPlugins'
// Plugin translations only (plain data). Manifests would load services before a test's `vi.mock`;
// a test that needs plugin routes, nav or features imports `src/plugins/testing/withBundledPlugins`.
registerBundledCatalogs();

// RTL's automatic cleanup is only auto-registered when Vitest `globals` is on.
// We use explicit imports (no globals), so unmount rendered trees after each test
// ourselves — otherwise renders accumulate in the shared jsdom document.
afterEach(() => {
  cleanup();
});

// jsdom has no IntersectionObserver; scrollspy-based components need a no-op stand-in.
class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

// jsdom has no matchMedia. useDarkMode (prefers-color-scheme) and DataTable's
// useMediaQuery both call it. Default: width queries match (desktop → table view)
// so existing management-page tests keep asserting the table; other queries
// (e.g. prefers-color-scheme: dark) do not match → light theme. Individual tests
// override this via vi.stubGlobal to exercise the mobile card view.
// Re-applied in a beforeEach (not stubbed once at file load) because some suites
// call vi.unstubAllGlobals() in their own afterEach (e.g. to reset a stubbed
// localStorage) — that would otherwise wipe this stub for the rest of that file.
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /min-width/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
});
