/**
 * Already Registered Email Trigger - BeSync Trust-Grade AI Platform
 *
 * Triggers reminder email when user tries to register with existing email.
 * Uses Firebase Extension "Trigger Email from Firestore" via the `mail` collection.
 *
 * @module already-registered-trigger
 * @version 1.0.0
 */

import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase-config'
import {
  type SupportedLocale,
  getAlreadyRegisteredEmailHtml,
  getAlreadyRegisteredEmailSubject,
  getListUnsubscribeHeaders,
} from './email-templates'

/**
 * Trigger an "already registered" reminder email
 *
 * Creates a document in the Firestore `mail` collection, which is
 * automatically processed by the Firebase Extension to send via Brevo SMTP.
 *
 * @param email - Recipient email address
 * @param locale - User's preferred language (defaults to 'en')
 * @returns Promise that resolves when the mail document is created
 */
export async function triggerAlreadyRegisteredEmail(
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
        subject: getAlreadyRegisteredEmailSubject(safeLocale),
        html: getAlreadyRegisteredEmailHtml(safeLocale, email),
      },
      // List-Unsubscribe headers for Gmail/Outlook one-click unsubscribe
      headers: getListUnsubscribeHeaders(email),
      // Custom metadata (prefixed with _ to avoid extension conflicts)
      _metadata: {
        type: 'already_registered_reminder',
        locale: safeLocale,
        createdAt: serverTimestamp(),
      },
    })

    console.log('[BeSync] Already registered email queued:', email, safeLocale)
  } catch (error) {
    // Log error but don't throw - email failure shouldn't block user flow
    console.error('[BeSync] Failed to queue already registered email:', error)
  }
}

export default triggerAlreadyRegisteredEmail
