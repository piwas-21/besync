import { useTranslation } from 'react-i18next'
import styles from './CTA.module.css'

export default function CTA() {
  const { t } = useTranslation('landing')

  return (
    <section className={styles.section} id="cta">
      <div className={styles.container}>
        <h2 className={styles.title}>{t('cta.title')}</h2>
        <p className={styles.subtitle}>{t('cta.subtitle')}</p>
        <button className={styles.ctaButton}>
          {t('cta.button')}
        </button>
      </div>
    </section>
  )
}
