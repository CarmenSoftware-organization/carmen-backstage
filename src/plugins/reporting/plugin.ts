import { lazy } from 'react';
import { FileText, LayoutGrid, LayoutDashboard } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Reporting plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'reporting',
  name: 'Reporting',
  version: '1.0.0',
  routes: [
    {
      path: '/report-form-groups',
      component: lazy(() => import('./pages/ReportFormGroupManagement')),
      requiredPermission: 'report_template.read',
      feature: 'report_form_groups',
    },
    {
      path: '/report-templates',
      component: lazy(() => import('./pages/ReportTemplateManagement')),
      requiredPermission: 'report_template.read',
      feature: 'report_templates',
    },
    {
      path: '/report-templates/new',
      component: lazy(() => import('./pages/ReportTemplateEdit')),
      requiredPermission: 'report_template.create',
      feature: 'report_templates',
    },
    {
      path: '/report-templates/:id/edit',
      component: lazy(() => import('./pages/ReportTemplateEdit')),
      requiredPermission: 'report_template.update',
      feature: 'report_templates',
    },
    {
      path: '/dashboard-templates',
      component: lazy(() => import('./pages/DashboardTemplateManagement')),
      requiredPermission: 'dashboard_template.read',
      feature: 'dashboard_templates',
    },
  ],
  nav: [
    { path: '/report-templates', labelKey: 'nav.reportTemplates', icon: FileText, permission: 'report_template.read', groupKey: 'navGroup.content', feature: 'report_templates', order: 10 },
    { path: '/report-form-groups', labelKey: 'nav.formGroups', icon: LayoutGrid, permission: 'report_template.read', groupKey: 'navGroup.content', feature: 'report_form_groups', order: 20 },
    { path: '/dashboard-templates', labelKey: 'nav.dashboardTemplates', icon: LayoutDashboard, permission: 'dashboard_template.read', groupKey: 'navGroup.content', feature: 'dashboard_templates', order: 30 },
  ],
  features: [
    { key: 'report_templates', labelKey: 'nav.reportTemplates', groupKey: 'navGroup.content', defaultState: 'active', order: 10 },
    { key: 'report_form_groups', labelKey: 'nav.formGroups', groupKey: 'navGroup.content', defaultState: 'active', order: 20 },
    { key: 'dashboard_templates', labelKey: 'nav.dashboardTemplates', groupKey: 'navGroup.content', defaultState: 'active', order: 30 },
  ],
};

export default plugin;
