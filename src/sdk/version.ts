/**
 * เวอร์ชันของ `@carmen/backstage-plugin-sdk` (semver) · The plugin SDK's version.
 *
 * - major: ลบหรือเปลี่ยนชื่อ/ความหมายของ export · an export removed, renamed or changed incompatibly
 * - minor: เพิ่ม export · an export added
 * - patch: แก้บั๊กโดยไม่เปลี่ยนสัญญา · a fix that keeps the contract
 *
 * plugin zip บันทึก `requires.sdk: >=<major>.<minor>.0 <<major+1>.0.0` ตอน pack; host ที่ SDK ไม่เข้าเงื่อนไขจะไม่โหลด plugin นั้น
 * A packed plugin records `requires.sdk`; a host whose SDK does not satisfy it skips the plugin.
 */
export const SDK_VERSION = '1.0.0';
