/**
 * BeSync Email Templates — Phase 3 Premium
 * Enterprise-grade, multilingual email templates with compliance features
 */

// Public entry point: the implementation lives in ./email-templates/.

export type { SupportedLocale, ContactNotificationData, EmailConfig } from './email-templates/types'
export {
  getWaitlistEmailHtml,
  getWaitlistEmailSubject,
  getListUnsubscribeHeaders,
} from './email-templates/waitlist'
export {
  getContactNotificationHtml,
  getContactNotificationSubject,
} from './email-templates/contact'
export {
  getAlreadyRegisteredEmailHtml,
  getAlreadyRegisteredEmailSubject,
} from './email-templates/already-registered'
