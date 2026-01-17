import { useTranslation } from 'react-i18next'
import styles from './Hero.module.css'

export default function Hero() {
  const { t } = useTranslation('landing')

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
        
        {/* Title */}
        <h1 className={styles.title}>
          {t('hero.title')}
          <span className={styles.accent}>{t('hero.titleAccent')}</span>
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
        <form className={styles.waitlistForm} id="waitlist">
          <input 
            type="email" 
            placeholder={t('form.emailPlaceholder', { ns: 'common' })}
            className={styles.emailInput}
            required
          />
          <button type="submit" className={styles.submitButton}>
            {t('buttons.getEarlyAccess', { ns: 'common' })}
          </button>
        </form>
        
        {/* Social Proof */}
        <p className={styles.socialProof}>
          {t('form.waitlistNote', { ns: 'common', count: 1247 })}
        </p>
      </div>

      {/* Scroll Cue */}
      <div className={styles.scrollCue} aria-hidden="true">
        <span>Scroll</span>
        <div className={styles.scrollLine} />
      </div>
    </section>
  )
}

