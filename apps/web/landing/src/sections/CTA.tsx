import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { addToWaitlist } from '../lib/waitlist'
import Toast from '../components/Toast'
import styles from './CTA.module.css'

export default function CTA() {
  const { t } = useTranslation('landing')
  
  // Form state
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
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
    
    const result = await addToWaitlist(email, 'cta')
    
    if (result.success) {
      setToast({
        message: "🎉 You're on the list!",
        type: 'success',
        isVisible: true
      })
      setEmail('')
    } else {
      setToast({
        message: result.error || 'Something went wrong',
        type: 'error',
        isVisible: true
      })
    }
    
    setIsLoading(false)
  }

  return (
    <section className={styles.section} id="cta">
      <div className={styles.container}>
        <h2 className={styles.title}>{t('cta.title')}</h2>
        <p className={styles.subtitle}>{t('cta.subtitle')}</p>
        
        <form className={styles.form} onSubmit={handleSubmit}>
          <input 
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('cta.emailPlaceholder')} 
            className={styles.input}
            required
            disabled={isLoading}
            aria-label="Email address"
          />
          <button 
            type="submit" 
            className={styles.ctaButton}
            disabled={isLoading}
          >
            {isLoading ? 'Joining...' : t('cta.button')}
          </button>
        </form>

        <div className={styles.trustRow}>
          <div className={styles.trustItem}>
            <span className={styles.iconGold}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            </span>
            <span>{t('cta.trust.gdpr')}</span>
          </div>
          
          <div className={styles.trustItem}>
            <span className={styles.iconText}>
              NL
            </span>
            <span>{t('cta.trust.madeIn')}</span>
          </div>
          
          <div className={styles.trustItem}>
            <span className={styles.iconCyan}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </span>
            <span>{t('cta.trust.noSpam')}</span>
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
