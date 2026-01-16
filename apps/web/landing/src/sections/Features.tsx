import { useTranslation } from 'react-i18next'
import styles from './Features.module.css'

export default function Features() {
  const { t } = useTranslation('landing')

  const features = [
    { key: 'syncMode', icon: '🎵' },
    { key: 'theVault', icon: '🔐' },
    { key: 'slotSystem', icon: '🎯' },
    { key: 'serendipity', icon: '✨' },
    { key: 'photoPrivacy', icon: '📸' },
  ]

  return (
    <section className={styles.section} id="features">
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <span className={styles.sectionNumber}>
            {t('features.sectionNumber')}
          </span>
          <h2 className={styles.title}>{t('features.title')}</h2>
          <p className={styles.subtitle}>{t('features.subtitle')}</p>
        </header>

        {/* Bento Grid */}
        <div className={styles.grid}>
          {features.map((feature) => (
            <article key={feature.key} className={styles.card}>
              <span className={styles.cardIcon}>{feature.icon}</span>
              <h3 className={styles.cardTitle}>
                {t(`features.items.${feature.key}.title`)}
              </h3>
              <p className={styles.cardDescription}>
                {t(`features.items.${feature.key}.description`)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
