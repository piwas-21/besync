import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import SectionBadge from '../components/SectionBadge'
import styles from './Trust.module.css'
import certificateStyles from './TrustCertificate.module.css'
import statsStyles from './TrustStats.module.css'

export default function Trust() {
  const { t } = useTranslation('landing')

  const badges = [
    { icon: '🧠', value: t('trust.features.agents'), label: 'Multi-Agent' },
    { icon: '🔬', value: t('trust.features.layers'), label: 'Architecture' },
    { icon: '🛡️', value: t('trust.features.standards'), label: 'Compliance' },
    { icon: '⚖️', value: t('trust.features.constraints'), label: 'Governance' },
  ]

  return (
    <SectionWrapper
      id="trust"
      variant="secondary"
      showHeader={false}
      className={styles.sectionContent}
    >
      <div className={styles.container}>
        {/* Background Orb */}
        <div className={styles.orb} aria-hidden="true" />

        {/* Header */}
        <div className={styles.header}>
          <SectionBadge number={t('trust.sectionNumber')} />
          <h2 className={styles.title}>{t('trust.title')}</h2>
          <p className={styles.subtitle}>{t('trust.subtitle')}</p>
        </div>

        {/* Trust Badge */}
        <div className={certificateStyles.certificate}>
          <div className={certificateStyles.certificateInner}>
            <div className={certificateStyles.certificateIcon}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </div>
            <div className={certificateStyles.certificateText}>
              <span className={certificateStyles.certificateLabel}>Trust-Grade</span>
              <span className={certificateStyles.certificateName}>AI Platform</span>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className={statsStyles.grid}>
          {badges.map((badge, index) => (
            <div key={index} className={statsStyles.badge}>
              <span className={statsStyles.badgeIcon}>{badge.icon}</span>
              <span className={statsStyles.badgeValue}>{badge.value}</span>
              <span className={statsStyles.badgeLabel}>{badge.label}</span>
            </div>
          ))}
        </div>
      </div>
    </SectionWrapper>
  )
}
