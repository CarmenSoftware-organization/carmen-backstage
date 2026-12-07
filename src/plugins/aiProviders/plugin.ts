import { lazy } from 'react';
import { Sparkles } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * AI Providers plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'ai_providers',
  name: 'AI Providers',
  version: '1.0.0',
  routes: [
    {
      path: '/purchase-request-ai-providers',
      component: lazy(() => import('./pages/AiProviderManagement')),
      requiredPermission: 'ai_provider.read',
      feature: 'ai_providers',
    },
  ],
  // บุ๊กมาร์กเดิม · legacy bookmark
  redirects: [{ from: '/ai-providers', to: '/purchase-request-ai-providers' }],
  nav: [
    { path: '/purchase-request-ai-providers', labelKey: 'nav.aiProvidersShort', icon: Sparkles, permission: 'ai_provider.read', groupKey: 'navGroup.ai', feature: 'ai_providers' },
  ],
  features: [
    { key: 'ai_providers', labelKey: 'nav.aiProviders', groupKey: 'navGroup.ai', defaultState: 'active' },
  ],
};

export default plugin;
