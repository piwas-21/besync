import type { IconName } from '../../design';
import type { TranslationKey } from '../../i18n';
import type { ReportReason } from '../../api/safety';

export interface ReportReasonOption {
  value: ReportReason;
  label: TranslationKey;
  icon: IconName;
}

/** The seven reasons, in the order they are shown. */
export const REPORT_REASONS: readonly ReportReasonOption[] = [
  { value: 'FAKE_PROFILE', label: 'report.reason.FAKE_PROFILE', icon: 'blockUser' },
  { value: 'HARASSMENT', label: 'report.reason.HARASSMENT', icon: 'warning' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'report.reason.INAPPROPRIATE_CONTENT', icon: 'hidden' },
  { value: 'SPAM', label: 'report.reason.SPAM', icon: 'mail' },
  { value: 'UNDERAGE', label: 'report.reason.UNDERAGE', icon: 'warningOctagon' },
  { value: 'SCAM', label: 'report.reason.SCAM', icon: 'safetyOff' },
  { value: 'OTHER', label: 'report.reason.OTHER', icon: 'edit' },
];
