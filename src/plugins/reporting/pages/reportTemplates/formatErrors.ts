import type { TFunction } from '../../../../i18n/types';
import { getErrorCode, getErrorDetail } from '../../../../utils/errorParser';

// รหัส error ของ backend ที่ชี้ปัญหา template_format โดยตรง — ข้อความ prod แบบทั่วไปของ
// getErrorDetail ซ่อนสาเหตุนี้ไว้ ทั้งที่แก้ได้เอง
// Backend codes that name a template_format problem the user can fix; getErrorDetail's generic
// prod message would hide them.
const FORMAT_ERRORS: Record<string, 'errorFormatLocked' | 'errorContentFormatMismatch'> = {
  REPORT_TEMPLATE_FORMAT_LOCKED: 'errorFormatLocked',
  REPORT_TEMPLATE_CONTENT_FORMAT_MISMATCH: 'errorContentFormatMismatch',
};

/** The dedicated message for a template_format error code, else the usual `getErrorDetail`. */
export const reportTemplateErrorDetail = (err: unknown, t: TFunction): string => {
  const code = getErrorCode(err);
  const key = code ? FORMAT_ERRORS[code] : undefined;
  return key ? t(`pages.reportTemplates.${key}`) : getErrorDetail(err, t);
};
