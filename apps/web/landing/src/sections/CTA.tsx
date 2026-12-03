import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { addToWaitlist } from '../lib/waitlist'
import { useWaitlistCount } from '../hooks/useWaitlistCount'
import Toast from '../components/Toast'
import styles from './CTA.module.css'
import formStyles from './CTAForm.module.css'
import trustStyles from './CTATrust.module.css'

export default function CTA() {
  const { t, i18n } = useTranslation('landing')
  
  // Form state
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
  // Shared waitlist count (same as Hero, default 1451)
  const { count: waitlistCount, increment: incrementWaitlist } = useWaitlistCount(1451)
  
  // Toast state
  const [toast, setToast] = useState<{
    message: string
    type: 'success' | 'error'
    isVisible: boolean
  }>({ message: '', type: 'success', isVisible: false })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (isLoading) return
    
    setIsLoading(true)
    
    const result = await addToWaitlist(email, 'cta', i18n.language as 'en' | 'nl' | 'tr' | 'fr' | 'de' | 'es')
    
    if (result.success) {
      // Different message for already-registered vs new signup
      const message = result.isExisting 
        ? "✅ You're already on the list! Check your email for confirmation."
        : "🎉 You're on the list! Check your inbox for confirmation."
      
      setToast({
        message,
        type: 'success',
        isVisible: true
      })
      setEmail('')
      if (!result.isExisting) {
        incrementWaitlist() // Update shared count only for new signups
      }
    } else {
      setToast({
        message: result.error || 'Something went wrong',
        type: 'error',
        isVisible: true
      })
    }
    
    setIsLoading(false)
  }

  // Format number with locale-aware separators
  const formatCount = (count: number): string => {
    return count.toLocaleString()
  }

  return (
    <section className={styles.section} id="cta">
      <div className={styles.container}>
        <h2 className={styles.title}>{t('cta.title')}</h2>
        <p className={styles.subtitle}>{t('cta.subtitle')}</p>
        
        <form className={formStyles.form} onSubmit={handleSubmit}>
          <input 
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('cta.emailPlaceholder')} 
            className={formStyles.input}
            required
            disabled={isLoading}
            aria-label="Email address"
          />
          <button 
            type="submit" 
            className={formStyles.ctaButton}
            disabled={isLoading}
          >
            {isLoading ? t('cta.joining', 'Joining...') : t('cta.button')}
          </button>
        </form>

        {/* Social Proof Counter */}
        {waitlistCount > 0 && (
          <p className={formStyles.socialProof}>
            {t('cta.socialProof.join', 'Join')}{' '}
            <strong>{formatCount(waitlistCount)}</strong>{' '}
            {t('cta.socialProof.others', 'others')}{' '}
            {t('cta.socialProof.separator', '•')}{' '}
            {t('cta.socialProof.noSpam', 'No spam, ever')}
          </p>
        )}

        {/* Trust Indicators (without No spam - already in social proof) */}
        <div className={trustStyles.trustRow}>
          <div className={trustStyles.trustItem}>
            <span className={trustStyles.iconGold}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            </span>
            <span>{t('cta.trust.gdpr')}</span>
          </div>
          
          <div className={trustStyles.trustItem}>
            <span className={trustStyles.iconText}>
              NL
            </span>
            <span>{t('cta.trust.madeIn')}</span>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      <Toast 
        message={toast.message}
        type={toast.type}
        isVisible={toast.isVisible}
        onClose={() => setToast(prev => ({ ...prev, isVisible: false }))}
      />
    </section>
  )
}
