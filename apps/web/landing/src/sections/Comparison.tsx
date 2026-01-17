import { useTranslation } from 'react-i18next'
import styles from './Comparison.module.css'

export default function Comparison() {
  const { t } = useTranslation('landing')

  const othersItems = t('comparison.others.items', { returnObjects: true }) as string[]
  const besyncItems = t('comparison.besync.items', { returnObjects: true }) as string[]

  return (
    <section className={styles.section} id="comparison">
      <div className={styles.container}>
        {/* Header */}
        <div className={styles.header}>
          <span className={styles.sectionNumber}>{t('comparison.sectionNumber')}</span>
          <h2 className={styles.title}>{t('comparison.title')}</h2>
        </div>

        {/* Comparison Table */}
        <div className={styles.table}>
          {/* Others Column */}
          <div className={`${styles.column} ${styles.others}`}>
            <div className={styles.columnHeader}>
              <span className={styles.columnLabel}>{t('comparison.others.label')}</span>
              <span className={styles.columnEmoji}>💀</span>
            </div>
            <ul className={styles.list}>
              {othersItems.map((item, index) => (
                <li key={index} className={styles.listItem}>
                  <span className={styles.iconX}>✕</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* VS Divider */}
          <div className={styles.divider}>
            <span>VS</span>
          </div>

          {/* BeSync Column */}
          <div className={`${styles.column} ${styles.besync}`}>
            <div className={styles.columnHeader}>
              <span className={styles.columnLabel}>{t('comparison.besync.label')}</span>
              <span className={styles.columnEmoji}>◆</span>
            </div>
            <ul className={styles.list}>
              {besyncItems.map((item, index) => (
                <li key={index} className={styles.listItem}>
                  <span className={styles.iconCheck}>✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
