/** Shared email template types. */

export type SupportedLocale = 'en' | 'nl' | 'tr' | 'fr' | 'de' | 'es'

export interface ContactNotificationData {
  name: string
  email: string
  subject: string
  message: string
  timestamp: string
}

export interface EmailConfig {
  email: string
  locale: SupportedLocale
}
