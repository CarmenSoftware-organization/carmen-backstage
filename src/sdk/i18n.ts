/**
 * @carmen/backstage-plugin-sdk/i18n
 *
 * ชนิดของ catalog แปลภาษาและตัวช่วยแปล
 * Translation catalog types and helpers.
 *
 * สัญญากับ plugin: ห้ามลบหรือเปลี่ยนชื่อ export ในไฟล์นี้โดยไม่ขึ้น major ของ SDK_VERSION
 * Contract: removing or renaming an export here is a breaking change (bump the SDK major).
 */
export { translate } from '../i18n/translate';
export type { Lang, TFunction, TKey } from '../i18n/types';
