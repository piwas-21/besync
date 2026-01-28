import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import SectionBadge from '../components/SectionBadge'
import styles from './Experience.module.css'

// App feature items
const APP_FEATURES = [
  { key: 'notifications', icon: '⚡' },
  { key: 'biometric', icon: '🔒' },
  { key: 'location', icon: '📍' },
  { key: 'darkMode', icon: '🌙' }
]

export default function Experience() {
  const { t } = useTranslation('landing')

  return (
    <SectionWrapper
      id="experience"
      variant="secondary"
      showHeader={false}
      className={styles.sectionContent}
    >
      {/* Background Orbs */}
      <div className={styles.background}>
        <div className={styles.orb1} aria-hidden="true" />
        <div className={styles.orb2} aria-hidden="true" />
        <div className={styles.orb3} aria-hidden="true" />
      </div>

      <div className={styles.container}>
        {/* Centered Header */}
        <div className={styles.header}>
          <SectionBadge number="05" />
          <h2 className={styles.title}>
            {t('experience.title.before')}{' '}
            <span className={styles.gradient}>{t('experience.title.brand')}</span>{' '}
            {t('experience.title.after')}
          </h2>
        </div>

        <div className={styles.content}>
          {/* Subtitle */}
          <p className={styles.subtitle}>{t('experience.subtitle')}</p>

          {/* Feature Grid */}
          <div className={styles.featuresGrid}>
            {APP_FEATURES.map((feature) => (
              <div key={feature.key} className={styles.featureItem}>
                <span className={styles.featureIcon}>{feature.icon}</span>
                <div className={styles.featureText}>
                  <strong>{t(`experience.features.${feature.key}.title`)}</strong>
                  <span>{t(`experience.features.${feature.key}.description`)}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Phone Mockup */}
          <div className={styles.phoneContainer}>
            <div className={styles.phoneGlow} aria-hidden="true" />
            
            <div className={styles.phoneMockup}>
              <div className={styles.phoneFrame}>
                <div className={styles.phoneNotch} />
                <div className={styles.phoneScreen}>
                  {/* Screen Header - Phone mockup is always dark-themed */}
                  <div className={styles.screenHeader}>
                    <span className={styles.screenLogo}>
                      <img src="/logo-dark.png" alt="BeSync" className={styles.screenLogoIcon} />
                      BeSync
                    </span>
                    <span className={styles.premiumBadge}>
                      <span className={styles.badgeDot} />
                      Premium Active
                    </span>
                  </div>
                  
                  {/* Profile Card */}
                  <div className={styles.profileCard}>
                    <div className={styles.profileImage}>
                      <div className={styles.profileGradient} />
                      <span className={styles.sparkle}>✨</span>
                    </div>
                    <div className={styles.profileInfo}>
                      <h4>Sarah, 28</h4>
                      <p>Amsterdam • 2km away</p>
                      <div className={styles.profileTags}>
                        <span className={styles.tagVerified}>✓ Verified</span>
                        <span className={styles.tagOnline}>● Online</span>
                      </div>
                    </div>
                  </div>
                  
                  {/* Action Buttons */}
                  <div className={styles.actionButtons}>
                    <button className={`${styles.actionBtn} ${styles.btnSkip}`}>✕</button>
                    <button className={`${styles.actionBtn} ${styles.btnStar}`}>★</button>
                    <button className={`${styles.actionBtn} ${styles.btnLike}`}>♥</button>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Cards */}
            <div className={styles.floatingCards}>
              <div className={`${styles.floatCard} ${styles.float1}`}>
                <span className={styles.floatIcon}>💬</span>
                <span className={styles.floatText}>New match!</span>
              </div>
              <div className={`${styles.floatCard} ${styles.float2}`}>
                <span className={styles.floatIcon}>🎯</span>
                <span className={styles.floatText}>98% Compatible</span>
              </div>
              <div className={`${styles.floatCard} ${styles.float3}`}>
                <span className={styles.floatIcon}>✈️</span>
                <span className={styles.floatText}>Trip to Paris</span>
              </div>
            </div>
          </div>

          {/* Store Buttons - Separate container for mobile ordering */}
          <div className={styles.storeButtons}>
            <a href="#" className={styles.storeButton}>
              <svg viewBox="0 0 24 24" fill="currentColor" className={styles.storeIcon}>
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
              </svg>
              <div className={styles.storeText}>
                <span className={styles.storeLabel}>{t('experience.store.comingSoon')}</span>
                <span className={styles.storeName}>App Store</span>
              </div>
            </a>
            <a href="#" className={styles.storeButton}>
              <svg viewBox="0 0 24 24" fill="currentColor" className={styles.storeIcon}>
                <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.6 3,21.09 3,20.5M16.81,15.12L6.05,21.34L14.54,12.85L16.81,15.12M20.16,10.81C20.5,11.08 20.75,11.5 20.75,12C20.75,12.5 20.5,12.92 20.16,13.19L17.89,14.5L15.39,12L17.89,9.5L20.16,10.81M6.05,2.66L16.81,8.88L14.54,11.15L6.05,2.66Z" />
              </svg>
              <div className={styles.storeText}>
                <span className={styles.storeLabel}>{t('experience.store.comingSoon')}</span>
                <span className={styles.storeName}>Google Play</span>
              </div>
            </a>
          </div>
        </div>
      </div>
    </SectionWrapper>
  )
}
