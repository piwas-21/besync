import { useState, type FormEvent, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useTypingEffect } from '../hooks/useTypingEffect'
import { useFadeQuote } from '../hooks/useFadeQuote'
import { useCountUp } from '../hooks/useCountUp'
import { useWaitlistCount } from '../hooks/useWaitlistCount'
import { addToWaitlist } from '../lib/waitlist'
import Toast from '../components/Toast'
import styles from './Hero.module.css'
import headingStyles from './HeroHeading.module.css'
import promiseStyles from './HeroPromises.module.css'
import waitlistStyles from './HeroWaitlist.module.css'

export default function Hero() {
  const { t, i18n } = useTranslation('landing')
  
  // Words to cycle through with typing animation (title) - from i18n
  const typingWords = useMemo(() => [
    t('hero.typingWords.reimagined'),
    t('hero.typingWords.transparent'),
    t('hero.typingWords.fair'),
    t('hero.typingWords.respectful')
  ], [t])

  // Manifesto phrases for secondary typing effect - from i18n
  const manifestoPhrases = useMemo(() => [
    t('hero.manifestoPhrases.wished'),
    t('hero.manifestoPhrases.sync'),
    t('hero.manifestoPhrases.resonance'),
    t('hero.manifestoPhrases.trust'),
    t('hero.manifestoPhrases.first')
  ], [t])

  const typedText = useTypingEffect({ words: typingWords })
  const { currentQuote, isVisible } = useFadeQuote({ 
    quotes: manifestoPhrases,
    displayTime: 4000,
    fadeTime: 600
  })
  
  // Form state
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
  // Dynamic waitlist count from Firebase
  const { count: waitlistCount, increment: incrementWaitlist } = useWaitlistCount(1451)
  
  // Animated waitlist counter (uses dynamic count from Firebase)
  const { formattedCount, increment } = useCountUp({ end: waitlistCount, duration: 2500, delay: 500 })
  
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
    
    const result = await addToWaitlist(email, 'hero', i18n.language as 'en' | 'nl' | 'tr' | 'fr' | 'de' | 'es')
    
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
        increment() // Animate counter +1 only for new signups
        incrementWaitlist() // Update cached count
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

  return (
    <section className={styles.hero}>
      {/* Background Orbs */}
      <div className={styles.orb1} aria-hidden="true" />
      <div className={styles.orb2} aria-hidden="true" />
      
      <div className={styles.container}>
        {/* Tagline */}
        <div className={headingStyles.tagline}>
          <span className={headingStyles.dot} />
          <span>{t('hero.tagline')}</span>
        </div>
        
        {/* Title with Typing Effect */}
        <h1 className={headingStyles.title}>
          {t('hero.title')}
          <span className={headingStyles.accent}>
            {typedText}
            <span className={headingStyles.cursor} aria-hidden="true">|</span>
          </span>
        </h1>
        
        {/* Manifesto Fade Quote */}
        <div className={headingStyles.manifesto}>
          <span className={`${headingStyles.manifestoText} ${isVisible ? headingStyles.fadeIn : headingStyles.fadeOut}`}>
            "{currentQuote}"
          </span>
        </div>
        
        {/* Promise Pills */}
        <div className={promiseStyles.promises}>
          <span className={promiseStyles.promisePill} data-type="danger">
            <span className="icon">🚫</span>
            {t('hero.promises.noAds')}
          </span>
          <span className={promiseStyles.promisePill} data-type="info">
            <span className="icon">💳</span>
            {t('hero.promises.noAutoRenewal')}
          </span>
          <span className={promiseStyles.promisePill} data-type="warning">
            <span className="icon">⏸️</span>
            {t('hero.promises.pausePremium')}
          </span>
          <span className={promiseStyles.promisePill} data-type="brand">
            <span className="icon">✈️</span>
            {t('hero.promises.travelMatching')}
          </span>
        </div>
        
        {/* Waitlist Form */}
        <div id="waitlist">
          <form className={waitlistStyles.waitlistForm} onSubmit={handleSubmit}>
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('form.emailPlaceholder', { ns: 'common' })}
              className={waitlistStyles.emailInput}
              required
              disabled={isLoading}
            />
            <button 
              type="submit" 
              className={waitlistStyles.submitButton}
              disabled={isLoading}
            >
              {isLoading ? 'Joining...' : t('buttons.getEarlyAccess', { ns: 'common' })}
            </button>
          </form>
        </div>
        
        {/* Social Proof with Count-Up Animation */}
        <p className={waitlistStyles.socialProof}>
          Join <span className={waitlistStyles.counter}>{formattedCount}</span> others • No spam, ever
        </p>

        {/* Trust Pillars Value Block */}
        <div className={promiseStyles.valueBlock}>
          <span className={promiseStyles.valuePill}>🔒 {t('hero.valueBlock.privacy')}</span>
          <span className={promiseStyles.valuePill}>⚖️ {t('hero.valueBlock.ethical')}</span>
          <span className={promiseStyles.valuePill}>🚫 {t('hero.valueBlock.noScroll')}</span>
          <span className={promiseStyles.valuePill}>💎 {t('hero.valueBlock.intent')}</span>
        </div>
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
