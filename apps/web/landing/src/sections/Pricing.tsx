import { useTranslation } from 'react-i18next'
import SectionBadge from '../components/SectionBadge'
import styles from './Pricing.module.css'

export default function Pricing() {
  const { t } = useTranslation('landing')

  const packages = [
    { key: 'weekly', popular: false },
    { key: 'monthly', popular: false },
    { key: 'quarterly', popular: true },
    { key: 'sixMonth', popular: false },
    { key: 'yearly', popular: false },
  ]

  return (
    <section className={styles.section} id="pricing">
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <SectionBadge number={t('pricing.sectionNumber')} />
          <h2 className={styles.title}>{t('pricing.title')}</h2>
          <p className={styles.subtitle}>{t('pricing.subtitle')}</p>
          <p className={styles.note}>{t('pricing.note')}</p>
        </header>

        {/* Pricing Cards Grid */}
        <div className={styles.grid}>
          {packages.map((pkg) => (
            <article 
              key={pkg.key} 
              className={`${styles.card} ${pkg.popular ? styles.cardPopular : ''}`}
            >
              <span className={styles.badge}>
                {t(`pricing.packages.${pkg.key}.badge`)}
              </span>
              <h3 className={styles.cardName}>
                {t(`pricing.packages.${pkg.key}.name`)}
              </h3>
              <div className={styles.priceWrapper}>
                <span className={styles.currency}>€</span>
                <span className={styles.price}>
                  {t(`pricing.packages.${pkg.key}.price`)}
                </span>
                <span className={styles.unit}>
                  {t(`pricing.packages.${pkg.key}.unit`)}
                </span>
              </div>
              <ul className={styles.featuresList}>
                {(t(`pricing.packages.${pkg.key}.features`, { returnObjects: true }) as string[]).map((feature, index) => (
                  <li key={index} className={styles.featureItem}>
                    {feature}
                  </li>
                ))}
              </ul>
              <button className={styles.ctaButton}>
                {t('buttons.getEarlyAccess', { ns: 'common' })}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
