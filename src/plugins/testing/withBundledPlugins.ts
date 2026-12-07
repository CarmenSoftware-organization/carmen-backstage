import { registerBundledPlugins } from '../bundled';
import { installedPlugins } from '../registry';

/**
 * Side-effect import for tests that read plugin routes, nav rows or features:
 * `import '../plugins/testing/withBundledPlugins';`. Translations are already registered by the
 * test setup, so only the manifests are added here. Safe to import from several files.
 */
if (installedPlugins().length === 0) registerBundledPlugins({ catalogs: false });
