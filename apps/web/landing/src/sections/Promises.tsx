import { useTranslation } from 'react-i18next'
import styles from './Promises.module.css'

export default function Promises() {
  const { t } = useTranslation('landing')

  const promises = [
    { key: 'noAds', icon: '🚫' },
    { key: 'noAutoRenewal', icon: '💳' },
    { key: 'flexPremium', icon: '⏸️' },
  ]

  return (
    <section className={styles.section} id="promises">
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <span className={styles.sectionNumber}>
            {t('promises.sectionNumber')}
          </span>
          <h2 className={styles.title}>{t('promises.title')}</h2>
          <p className={styles.subtitle}>{t('promises.subtitle')}</p>
        </header>

        {/* Promise Cards Grid */}
        <div className={styles.grid}>
          {promises.map((promise) => (
            <article key={promise.key} className={styles.card}>
              <span className={styles.cardIcon}>{promise.icon}</span>
              <h3 className={styles.cardTitle}>
                {t(`promises.items.${promise.key}.title`)}
              </h3>
              <p className={styles.cardSubtitle}>
                {t(`promises.items.${promise.key}.subtitle`)}
              </p>
              <p className={styles.cardDescription}>
                {t(`promises.items.${promise.key}.description`)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
