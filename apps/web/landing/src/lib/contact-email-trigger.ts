/**
 * Contact Email Trigger - BeSync Trust-Grade AI Platform
 *
 * Triggers admin notification email after contact form submission.
 * Uses Firebase Extension "Trigger Email from Firestore" via the `mail` collection.
 *
 * @module contact-email-trigger
 * @version 1.0.0
 */

import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase-config'
import {
  type ContactNotificationData,
  getContactNotificationHtml,
  getContactNotificationSubject,
} from './email-templates'

// Admin email for receiving contact form notifications
const ADMIN_EMAIL = 'admin@besync.app'

/**
 * Trigger an admin notification email for contact form submission
 *
 * Creates a document in the Firestore `mail` collection, which is
 * automatically processed by the Firebase Extension to send via Brevo SMTP.
 *
 * @param data - Contact form submission data
 * @returns Promise that resolves when the mail document is created
 *
 * @example
 * ```typescript
 * await triggerContactNotification({
 *   name: 'John Doe',
 *   email: 'john@example.com',
 *   subject: 'general',
 *   message: 'Hello, I have a question...',
 *   timestamp: new Date().toISOString(),
 * })
 * ```
 */
export async function triggerContactNotification(
  data: Omit<ContactNotificationData, 'timestamp'>
): Promise<void> {
  try {
    // Prepare data with timestamp
    const notificationData: ContactNotificationData = {
      ...data,
      timestamp: new Date().toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Amsterdam',
      }),
    }

    // Create mail document for Firebase Extension
    // Note: Fields must match extension schema. Custom fields go in _metadata.
    await addDoc(collection(db, 'mail'), {
      to: ADMIN_EMAIL,
      replyTo: data.email, // Allow quick reply to sender
      message: {
        subject: getContactNotificationSubject(notificationData),
        html: getContactNotificationHtml(notificationData),
      },
      // Custom metadata (prefixed with _ to avoid extension conflicts)
      _metadata: {
        type: 'contact_notification',
        senderName: data.name,
        senderEmail: data.email,
        category: data.subject,
        createdAt: serverTimestamp(),
      },
    })

    console.log('[BeSync] Contact notification email queued for:', data.email)
  } catch (error) {
    // Log error but don't throw - email failure shouldn't block form submission
    console.error('[BeSync] Failed to queue contact notification:', error)
    // In production, this could be sent to error tracking (e.g., Sentry)
  }
}

export default triggerContactNotification
