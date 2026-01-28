import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import styles from './Manifesto.module.css'

// 6 Promise cards configuration
const PROMISES = [
  { key: 'noAds', icon: '🚫', number: '01' },
  { key: 'noAutoRenewal', icon: '💳', number: '02' },
  { key: 'pausePremium', icon: '⏸️', number: '03' },
  { key: 'transparentAlgo', icon: '👁️', number: '04' },
  { key: 'privacyFirst', icon: '🔒', number: '05' },
  { key: 'travelMatching', icon: '✈️', number: '06' }
]

export default function Manifesto() {
  const { t } = useTranslation('landing')

  return (
    <SectionWrapper
      id="manifesto"
      variant="secondary"
      number="01"
      title={t('manifesto.title')}
      headerClassName={styles.header}
    >
      {/* Problem Statement with Strikethrough */}
      <p className={styles.statement}>
        {t('manifesto.statement.before')}{' '}
        <span className={styles.strikethrough}>{t('manifesto.statement.strike')}</span>{' '}
        <span className={styles.highlight}>{t('manifesto.statement.after')}</span>
      </p>
      
      {/* Description */}
      <p className={styles.description}>{t('manifesto.description')}</p>
      
      {/* Promise Cards Grid */}
      <div className={styles.grid}>
        {PROMISES.map((promise) => (
          <div key={promise.key} className={styles.card}>
            <span className={styles.cardNumber}>{promise.number}</span>
            <span className={styles.cardIcon}>{promise.icon}</span>
            <h3 className={styles.cardTitle}>
              {t(`manifesto.promises.${promise.key}.title`)}
            </h3>
            <p className={styles.cardDescription}>
              {t(`manifesto.promises.${promise.key}.description`)}
            </p>
          </div>
        ))}
      </div>
    </SectionWrapper>
  )
}
