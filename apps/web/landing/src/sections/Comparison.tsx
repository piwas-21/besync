import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import styles from './Comparison.module.css'
import layoutStyles from './ComparisonLayout.module.css'

/**
 * Comparison Section
 * 
 * Shows side-by-side comparison: Industry vs BeSync.
 * Uses SectionWrapper with 'secondary' variant.
 * 
 * Section Order: 3 (after Features, before WhyBeSyncIsSafer)
 * Variant: secondary (ocean-mid background)
 */
export default function Comparison() {
  const { t } = useTranslation('landing')

  const othersItems = t('comparison.others.items', { returnObjects: true }) as string[]
  const besyncItems = t('comparison.besync.items', { returnObjects: true }) as string[]

  return (
    <SectionWrapper
      id="comparison"
      variant="secondary"
      number={t('comparison.sectionNumber')}
      title={t('comparison.title')}
    >
      {/* Comparison Table */}
      <div className={styles.table}>
        
        {/* LEFT: THE INDUSTRY */}
        <div className={`${styles.column} ${styles.others}`}>
          <div className={layoutStyles.columnHeader}>
            <span className={styles.columnIcon} role="img" aria-label="Dead rose">🥀</span>
            <span className={styles.columnLabel}>{t('comparison.others.label')}</span>
          </div>
          <ul className={layoutStyles.list}>
            {othersItems.map((item) => (
              <li key={item} className={styles.listItem}>
                <div className={styles.iconWrapper}>
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </div>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* RIGHT: THE SYNC WAY */}
        <div className={`${styles.column} ${styles.besync}`}>
          <div className={layoutStyles.columnHeader}>
            <span className={styles.columnIcon} role="img" aria-label="Diamond">💎</span>
            <span className={styles.columnLabel}>{t('comparison.besync.label')}</span>
          </div>
          <ul className={layoutStyles.list}>
            {besyncItems.map((item) => (
              <li key={item} className={styles.listItem}>
                <div className={styles.iconWrapper}>
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

      </div>
    </SectionWrapper>
  )
}
