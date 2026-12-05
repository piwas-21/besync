import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { doc, updateDoc, query, where, getDocs, collection } from 'firebase/firestore'
import { db } from '../lib/firebase-config'
import styles from './LegalPage.module.css'

/**
 * Unsubscribe Page — BeSync Email Preferences
 * 
 * Handles email unsubscribe functionality for GDPR/CAN-SPAM compliance.
 * Users can unsubscribe from waitlist and marketing emails via link in email footer.
 */
export default function Unsubscribe() {
  const [searchParams] = useSearchParams()
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'invalid' | 'no-token'>('loading')
  const [email, setEmail] = useState<string>('')

  // Token generation (must match lib/email-templates/helpers.ts)
  const generateToken = useCallback((emailAddress: string): string => {
    const hash = emailAddress.split('').reduce((a, b) => {
      a = ((a << 5) - a) + (b.codePointAt(0) ?? 0)
      return a & a
    }, 0)
    return Math.abs(hash).toString(36)
  }, [])

  const handleUnsubscribe = useCallback(async (emailAddress: string, token: string) => {
    try {
      // Verify token (simple hash verification)
      const expectedToken = generateToken(emailAddress)
      if (token !== expectedToken) {
        setStatus('invalid')
        return
      }

      // Find waitlist document by email
      const waitlistRef = collection(db, 'waitlist')
      const q = query(waitlistRef, where('email', '==', emailAddress.toLowerCase()))
      const snapshot = await getDocs(q)

      if (snapshot.empty) {
        // Email not found, but don't reveal this for privacy
        setStatus('success')
        return
      }

      // Update document with unsubscribed flag
      const docRef = doc(db, 'waitlist', snapshot.docs[0].id)
      await updateDoc(docRef, {
        unsubscribed: true,
        unsubscribedAt: new Date(),
      })

      setStatus('success')
    } catch (error) {
      console.error('[BeSync] Unsubscribe error:', error)
      setStatus('error')
    }
  }, [generateToken])

  useEffect(() => {
    const emailParam = searchParams.get('email')
    const tokenParam = searchParams.get('token')

    // Early return for missing params - schedule status update
    if (!emailParam || !tokenParam) {
      // Using setTimeout to avoid direct setState in effect
      const timer = setTimeout(() => setStatus('no-token'), 0)
      return () => clearTimeout(timer)
    }

    // Schedule state updates to avoid synchronous setState in effect
    setTimeout(() => setEmail(emailParam), 0)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Async function updates state via external system (Firebase)
    handleUnsubscribe(emailParam, tokenParam)
  }, [searchParams, handleUnsubscribe])

  return (
    <div className={styles.container}>
      <div className={styles.content}>
        <h1 className={styles.title}>Email Preferences</h1>

        {status === 'loading' && (
          <div className={styles.section}>
            <p className={styles.text}>Processing your request...</p>
          </div>
        )}

        {status === 'success' && (
          <div className={styles.section}>
            <div style={{ fontSize: '48px', marginBottom: '24px' }}>✅</div>
            <h2 className={styles.subtitle}>Successfully Unsubscribed</h2>
            <p className={styles.text}>
              {email ? `We've removed ${email} from our mailing list.` : "You've been unsubscribed."}
            </p>
            <p className={styles.text} style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>
              You will no longer receive waitlist updates from BeSync.
              If you change your mind, you can always sign up again at{' '}
              <a href="https://besync.app" style={{ color: 'var(--bio-cyan)' }}>besync.app</a>.
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className={styles.section}>
            <div style={{ fontSize: '48px', marginBottom: '24px' }}>❌</div>
            <h2 className={styles.subtitle}>Something Went Wrong</h2>
            <p className={styles.text}>
              We couldn't process your unsubscribe request. Please try again later or contact us at{' '}
              <a href="mailto:admin@besync.app" style={{ color: 'var(--bio-cyan)' }}>admin@besync.app</a>.
            </p>
          </div>
        )}

        {status === 'invalid' && (
          <div className={styles.section}>
            <div style={{ fontSize: '48px', marginBottom: '24px' }}>⚠️</div>
            <h2 className={styles.subtitle}>Invalid Link</h2>
            <p className={styles.text}>
              This unsubscribe link appears to be invalid or expired.
              If you need help managing your email preferences, please contact us at{' '}
              <a href="mailto:admin@besync.app" style={{ color: 'var(--bio-cyan)' }}>admin@besync.app</a>.
            </p>
          </div>
        )}

        {status === 'no-token' && (
          <div className={styles.section}>
            <div style={{ fontSize: '48px', marginBottom: '24px' }}>📧</div>
            <h2 className={styles.subtitle}>Manage Your Subscriptions</h2>
            <p className={styles.text}>
              To unsubscribe from BeSync emails, please use the unsubscribe link 
              at the bottom of any email you've received from us.
            </p>
            <p className={styles.text} style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>
              Can't find the email? No problem! Contact us at{' '}
              <a href="mailto:admin@besync.app" style={{ color: 'var(--bio-cyan)' }}>admin@besync.app</a>{' '}
              and we'll help you manage your preferences.
            </p>
          </div>
        )}

        <div className={styles.section} style={{ textAlign: 'center', borderBottom: 'none' }}>
          <a href="/" className="btn btn-primary">
            Return to BeSync
          </a>
        </div>
      </div>
    </div>
  )
}

