import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import styles from './WhyBeSyncIsSafer.module.css'

// Safety pillars configuration
const SAFETY_PILLARS = [
  { key: 'explainability', icon: '🔮', number: '01' },
  { key: 'respectBased', icon: '💜', number: '02' },
  { key: 'noManipulation', icon: '🚫', number: '03' },
  { key: 'governance', icon: '🛡️', number: '04' }
]

/**
 * WhyBeSyncIsSafer Section
 * 
 * Displays 4 safety pillars demonstrating BeSync's trust-first approach.
 * Uses SectionWrapper with 'primary' variant for correct background alternation.
 * 
 * Section Order: 4 (after Comparison, before Experience)
 * Variant: primary (ocean-deep background)
 */
export default function WhyBeSyncIsSafer() {
  const { t } = useTranslation('landing')

  return (
    <SectionWrapper
      id="safety"
      variant="primary"
      number={t('whySafer.sectionNumber')}
      title={t('whySafer.title')}
      subtitle={t('whySafer.subtitle')}
    >
      {/* Background Gradient Orb */}
      <div className={styles.background} aria-hidden="true">
        <div className={styles.gradientOrb} />
      </div>

      {/* Safety Pillars Grid */}
      <div className={styles.grid}>
        {SAFETY_PILLARS.map((pillar) => (
          <article key={pillar.key} className={styles.card}>
            <div className={styles.cardHeader}>
              <span className={styles.cardNumber}>{pillar.number}</span>
              <span className={styles.cardIcon}>{pillar.icon}</span>
            </div>
            <h3 className={styles.cardTitle}>
              {t(`whySafer.pillars.${pillar.key}.title`)}
            </h3>
            <p className={styles.cardDescription}>
              {t(`whySafer.pillars.${pillar.key}.description`)}
            </p>
          </article>
        ))}
      </div>

      {/* Trust Anchor CTA */}
      <div className={styles.ctaBlock}>
        <a href="#hero" className={styles.ctaButton}>
          {t('whySafer.cta')}
        </a>
      </div>
    </SectionWrapper>
  )
}
