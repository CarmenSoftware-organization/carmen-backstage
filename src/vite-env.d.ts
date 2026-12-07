/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly REACT_APP_API_BASE_URL?: string;
  readonly REACT_APP_API_APP_ID?: string;
  /** Optional. Sent as `x-app-secret` when set — required only once this app's `require_secret` is on. */
  readonly REACT_APP_API_APP_SECRET?: string;
  readonly REACT_APP_ENV?: string;
  readonly REACT_APP_BUILD_DATE?: string;
  readonly REACT_APP_BUILD_SHA?: string;
  readonly REACT_APP_OTEL_ENVIRONMENT?: string;
  /**
   * `bundled` (default): plugins compiled in from the submodules. `runtime`: plugins loaded at boot
   * from the zips uploaded to the backend (`/api-system/plugins/active`). See docs/runtime-plugins.md.
   */
  readonly REACT_APP_PLUGIN_MODE?: 'bundled' | 'runtime';
  /** package.json version, injected by vite.config.mts; plugins check `requires.host` against it. */
  readonly REACT_APP_HOST_VERSION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
