import { useTranslation } from 'react-i18next'
import styles from './Manifesto.module.css'

export default function Manifesto() {
  const { t } = useTranslation('landing')

  return (
    <section className={styles.section} id="manifesto">
      <div className={styles.container}>
        {/* Section Number */}
        <span className={styles.sectionNumber}>
          {t('manifesto.sectionNumber')}
        </span>
        
        {/* Title */}
        <h2 className={styles.title}>{t('manifesto.title')}</h2>
        
        {/* Core Statement - with breathing glow */}
        <p className={styles.statement}>{t('manifesto.statement')}</p>
        
        {/* Divider */}
        <div className={styles.divider} aria-hidden="true" />
        
        {/* Philosophy Lines */}
        <div className={styles.philosophy}>
          <p className={styles.philosophyLine}>{t('manifesto.philosophy.line1')}</p>
          <p className={styles.philosophyLine}>{t('manifesto.philosophy.line2')}</p>
          <p className={styles.philosophyLine}>{t('manifesto.philosophy.line3')}</p>
          <p className={styles.philosophyLine}>{t('manifesto.philosophy.line4')}</p>
        </div>
      </div>
    </section>
  )
}
