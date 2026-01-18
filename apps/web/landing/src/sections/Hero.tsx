import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useTypingEffect } from '../hooks/useTypingEffect'
import { useCountUp } from '../hooks/useCountUp'
import { addToWaitlist } from '../lib/waitlist'
import Toast from '../components/Toast'
import styles from './Hero.module.css'

// Words to cycle through with typing animation
const TYPING_WORDS = ['Reimagined.', 'Transparent.', 'Fair.', 'Respectful.']

export default function Hero() {
  const { t } = useTranslation('landing')
  const typedText = useTypingEffect({ words: TYPING_WORDS })
  
  // Form state
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
  // Animated waitlist counter
  const { formattedCount, increment } = useCountUp({ end: 3247, duration: 2500, delay: 500 })
  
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
    
    const result = await addToWaitlist(email, 'hero')
    
    if (result.success) {
      setToast({
        message: "🎉 You're on the list!",
        type: 'success',
        isVisible: true
      })
      setEmail('')
      increment() // Animate counter +1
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
    <section className={styles.hero}>
      {/* Background Orbs */}
      <div className={styles.orb1} aria-hidden="true" />
      <div className={styles.orb2} aria-hidden="true" />
      
      <div className={styles.container}>
        {/* Tagline */}
        <div className={styles.tagline}>
          <span className={styles.dot} />
          <span>{t('hero.tagline')}</span>
        </div>
        
        {/* Title with Typing Effect */}
        <h1 className={styles.title}>
          {t('hero.title')}
          <span className={styles.accent}>
            {typedText}
            <span className={styles.cursor} aria-hidden="true">|</span>
          </span>
        </h1>
        
        {/* Description */}
        <p className={styles.description}>
          {t('hero.description')}{' '}
          <strong>{t('hero.descriptionBold')}</strong>
        </p>
        
        {/* Promise Pills */}
        <div className={styles.promises}>
          <span className={styles.pill}>🚫 {t('hero.promises.noAds')}</span>
          <span className={styles.pill}>💳 {t('hero.promises.noAutoRenewal')}</span>
          <span className={styles.pill}>⏸️ {t('hero.promises.pausePremium')}</span>
          <span className={styles.pill}>✈️ {t('hero.promises.travelMatching')}</span>
        </div>
        
        {/* Waitlist Form */}
        <form className={styles.waitlistForm} id="waitlist" onSubmit={handleSubmit}>
          <input 
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('form.emailPlaceholder', { ns: 'common' })}
            className={styles.emailInput}
            required
            disabled={isLoading}
          />
          <button 
            type="submit" 
            className={styles.submitButton}
            disabled={isLoading}
          >
            {isLoading ? 'Joining...' : t('buttons.getEarlyAccess', { ns: 'common' })}
          </button>
        </form>
        
        {/* Social Proof with Count-Up Animation */}
        <p className={styles.socialProof}>
          Join <span className={styles.counter}>{formattedCount}</span> others • No spam, ever
        </p>
      </div>

      {/* Scroll Cue */}
      <div className={styles.scrollCue} aria-hidden="true">
        <span>Scroll</span>
        <div className={styles.scrollLine} />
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
