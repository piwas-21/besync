import { useTranslation } from 'react-i18next'
import styles from './CTA.module.css'

export default function CTA() {
  const { t } = useTranslation('landing')

  return (
    <section className={styles.section} id="cta">
      <div className={styles.container}>
        <h2 className={styles.title}>{t('cta.title')}</h2>
        <p className={styles.subtitle}>{t('cta.subtitle')}</p>
        
        <form className={styles.form} onSubmit={(e) => e.preventDefault()}>
          <input 
            type="email" 
            placeholder={t('cta.emailPlaceholder')} 
            className={styles.input}
            required
            aria-label="Email address"
          />
          <button type="submit" className={styles.ctaButton}>
            {t('cta.button')}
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
            <span className={styles.iconViolet}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
            </span>
            <span>{t('cta.trust.noSpam')}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
