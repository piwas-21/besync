/**
 * Waitlist Email Trigger - BeSync Trust-Grade AI Platform
 *
 * Triggers confirmation email after successful waitlist signup.
 * Uses Firebase Extension "Trigger Email from Firestore" via the `mail` collection.
 *
 * @module waitlist-email-trigger
 * @version 1.0.0
 */

import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase-config'
import {
  type SupportedLocale,
  getWaitlistEmailHtml,
  getWaitlistEmailSubject,
  getListUnsubscribeHeaders,
} from './email-templates'

/**
 * Trigger a waitlist confirmation email
 *
 * Creates a document in the Firestore `mail` collection, which is
 * automatically processed by the Firebase Extension to send via Brevo SMTP.
 *
 * @param email - Recipient email address
 * @param locale - User's preferred language (defaults to 'en')
 * @returns Promise that resolves when the mail document is created
 *
 * @example
 * ```typescript
 * await triggerWaitlistEmail('user@example.com', 'nl')
 * ```
 */
export async function triggerWaitlistEmail(
  email: string,
  locale: SupportedLocale = 'en'
): Promise<void> {
  try {
    // Validate locale falls back to English if unsupported
    const validLocales: SupportedLocale[] = ['en', 'nl', 'tr', 'fr', 'de', 'es']
    const safeLocale = validLocales.includes(locale) ? locale : 'en'

    // Create mail document for Firebase Extension
    // Note: Fields must match extension schema. Custom fields go in _metadata.
    await addDoc(collection(db, 'mail'), {
      to: email,
      message: {
        subject: getWaitlistEmailSubject(safeLocale),
        html: getWaitlistEmailHtml(safeLocale, email),
      },
      // List-Unsubscribe headers for Gmail/Outlook one-click unsubscribe
      headers: getListUnsubscribeHeaders(email),
      // Custom metadata (prefixed with _ to avoid extension conflicts)
      _metadata: {
        type: 'waitlist_confirmation',
        locale: safeLocale,
        createdAt: serverTimestamp(),
      },
    })

    console.log('[BeSync] Waitlist confirmation email queued:', email, safeLocale)
  } catch (error) {
    // Log error but don't throw - email failure shouldn't block signup
    console.error('[BeSync] Failed to queue waitlist email:', error)
    // In production, this could be sent to error tracking (e.g., Sentry)
  }
}

export default triggerWaitlistEmail
