/**
 * @carmen/backstage-plugin-sdk/pages
 *
 * ตัวโหลดหน้าของ core ที่ plugin เอาไปผูก route ได้ — ใช้กับ `lazy()` ใน manifest
 * Lazy loaders for core pages a plugin may mount on its own route: `lazy(loadProfilePage)`.
 *
 * Contract: removing or renaming an export here is a breaking change (bump the SDK major).
 */
export const loadProfilePage = () => import('../pages/Profile');
