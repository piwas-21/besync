import { useTranslation } from 'react-i18next'
import styles from './Problem.module.css'

export default function Problem() {
  const { t } = useTranslation('landing')

  const issues = [
    { key: 'autoRenewal', icon: '🔄' },
    { key: 'constantAds', icon: '📢' },
    { key: 'expensivePricing', icon: '💸' },
    { key: 'useItOrLose', icon: '⏳' },
    { key: 'hiddenAlgorithms', icon: '🎭' },
    { key: 'fakeProfiles', icon: '👻' },
  ]

  return (
    <section className={styles.section} id="problem">
      <div className={styles.container}>
        {/* Title */}
        <h2 className={styles.title}>{t('problem.title')}</h2>
        
        {/* Subtitle - emotional hook */}
        <p className={styles.subtitle}>{t('problem.subtitle')}</p>
        
        {/* Description - empathy statement */}
        <p className={styles.description}>{t('problem.description')}</p>
        
        {/* Conclusion - call to action */}
        <p className={styles.conclusion}>{t('problem.conclusion')}</p>
        
        {/* Issues Grid */}
        <div className={styles.issuesGrid}>
          {issues.map((issue) => (
            <div 
              key={issue.key} 
              className={`${styles.issuePill} ${styles.fadeIn}`}
            >
              <span className={styles.issueIcon}>{issue.icon}</span>
              <span>{t(`problem.issues.${issue.key}`)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
