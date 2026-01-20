import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import styles from './LegalPage.module.css'

export default function Terms() {
  const { t } = useTranslation('legal')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  // Sync theme with document
  useEffect(() => {
    const updateTheme = () => {
      const currentTheme = document.documentElement.getAttribute('data-theme') as 'dark' | 'light'
      setTheme(currentTheme || 'dark')
    }
    updateTheme()
    
    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  return (
    <div className={styles.page}>
      {/* Navigation */}
      <nav className={styles.nav}>
        <div className={styles.navInner}>
          <Link to="/" className={styles.logo}>
            <img 
              src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'} 
              alt="BeSync" 
              className={styles.logoIcon} 
            />
            <span className={styles.logoText}>BeSync</span>
          </Link>
          <Link to="/" className={styles.backButton}>
            ← {t('backToHome')}
          </Link>
        </div>
      </nav>

      {/* Content */}
      <main className={styles.main}>
        <div className={styles.container}>
          <header className={styles.header}>
            <h1>{t('terms.title')}</h1>
            <p className={styles.updated}>{t('terms.lastUpdated')}</p>
          </header>

          <div className={styles.content}>
            {/* Section 1: Acceptance */}
            <section className={styles.section}>
              <h2>1. {t('terms.sections.acceptance.title')}</h2>
              <p>{t('terms.sections.acceptance.p1')}</p>
              <p>{t('terms.sections.acceptance.p2')}</p>
            </section>

            {/* Section 2: Eligibility */}
            <section className={styles.section}>
              <h2>2. {t('terms.sections.eligibility.title')}</h2>
              <p>{t('terms.sections.eligibility.intro')}</p>
              <ul>
                <li>{t('terms.sections.eligibility.age')}</li>
                <li>{t('terms.sections.eligibility.contract')}</li>
                <li>{t('terms.sections.eligibility.laws')}</li>
                <li>{t('terms.sections.eligibility.banned')}</li>
              </ul>
            </section>

            {/* Section 3: Your Account */}
            <section className={styles.section}>
              <h2>3. {t('terms.sections.account.title')}</h2>
              <p>{t('terms.sections.account.intro')}</p>
              <ul>
                <li>{t('terms.sections.account.accurate')}</li>
                <li>{t('terms.sections.account.security')}</li>
                <li>{t('terms.sections.account.activities')}</li>
                <li>{t('terms.sections.account.notify')}</li>
              </ul>
              <p>{t('terms.sections.account.reserve')}</p>
            </section>

            {/* Section 4: User Conduct */}
            <section className={styles.section}>
              <h2>4. {t('terms.sections.conduct.title')}</h2>
              <p>{t('terms.sections.conduct.intro')}</p>
              <ul>
                <li>{t('terms.sections.conduct.harass')}</li>
                <li>{t('terms.sections.conduct.false')}</li>
                <li>{t('terms.sections.conduct.impersonate')}</li>
                <li>{t('terms.sections.conduct.commercial')}</li>
                <li>{t('terms.sections.conduct.malicious')}</li>
                <li>{t('terms.sections.conduct.unauthorized')}</li>
                <li>{t('terms.sections.conduct.scrape')}</li>
                <li>{t('terms.sections.conduct.laws')}</li>
              </ul>
            </section>

            {/* Section 5: Premium Subscriptions */}
            <section className={styles.section}>
              <h2>5. {t('terms.sections.premium.title')}</h2>
              
              <h3>5.1 {t('terms.sections.premium.noAutoRenewal.title')}</h3>
              <p>{t('terms.sections.premium.noAutoRenewal.text')}</p>

              <h3>5.2 {t('terms.sections.premium.packages.title')}</h3>
              <ul>
                <li><strong>Weekly:</strong> €4.99 for 7 days</li>
                <li><strong>Monthly:</strong> €14.99 for 30 days</li>
                <li><strong>Quarterly:</strong> €34.99 for 90 days</li>
                <li><strong>6-Month:</strong> €59.99 for 180 days</li>
                <li><strong>Yearly:</strong> €99.99 for 365 days</li>
              </ul>
              <p>{t('terms.sections.premium.packages.note')}</p>

              <h3>5.3 {t('terms.sections.premium.flex.title')}</h3>
              <p>{t('terms.sections.premium.flex.text')}</p>

              <h3>5.4 {t('terms.sections.premium.refunds.title')}</h3>
              <p>{t('terms.sections.premium.refunds.text')}</p>
            </section>

            {/* Section 6: Content */}
            <section className={styles.section}>
              <h2>6. {t('terms.sections.content.title')}</h2>
              
              <h3>6.1 {t('terms.sections.content.yours.title')}</h3>
              <p>{t('terms.sections.content.yours.text')}</p>

              <h3>6.2 {t('terms.sections.content.prohibited.title')}</h3>
              <p>{t('terms.sections.content.prohibited.intro')}</p>
              <ul>
                <li>{t('terms.sections.content.prohibited.illegal')}</li>
                <li>{t('terms.sections.content.prohibited.ip')}</li>
                <li>{t('terms.sections.content.prohibited.nudity')}</li>
                <li>{t('terms.sections.content.prohibited.violence')}</li>
                <li>{t('terms.sections.content.prohibited.spam')}</li>
              </ul>
            </section>

            {/* Section 7: Safety */}
            <section className={styles.section}>
              <h2>7. {t('terms.sections.safety.title')}</h2>
              <p>{t('terms.sections.safety.intro')}</p>
              <div className={styles.safetyTips}>
                <p><strong>{t('terms.sections.safety.tips.label')}</strong></p>
                <ul>
                  <li>{t('terms.sections.safety.tips.financial')}</li>
                  <li>{t('terms.sections.safety.tips.public')}</li>
                  <li>{t('terms.sections.safety.tips.tell')}</li>
                  <li>{t('terms.sections.safety.tips.report')}</li>
                </ul>
              </div>
            </section>

            {/* Section 8: Intellectual Property */}
            <section className={styles.section}>
              <h2>8. {t('terms.sections.ip.title')}</h2>
              <p>{t('terms.sections.ip.text')}</p>
            </section>

            {/* Section 9: Disclaimers */}
            <section className={styles.section}>
              <h2>9. {t('terms.sections.disclaimers.title')}</h2>
              <p>{t('terms.sections.disclaimers.intro')}</p>
              <ul>
                <li>{t('terms.sections.disclaimers.match')}</li>
                <li>{t('terms.sections.disclaimers.accuracy')}</li>
                <li>{t('terms.sections.disclaimers.uninterrupted')}</li>
              </ul>
            </section>

            {/* Section 10: Limitation of Liability */}
            <section className={styles.section}>
              <h2>10. {t('terms.sections.liability.title')}</h2>
              <p>{t('terms.sections.liability.text')}</p>
            </section>

            {/* Section 11: Governing Law */}
            <section className={styles.section}>
              <h2>11. {t('terms.sections.law.title')}</h2>
              <p>{t('terms.sections.law.text')}</p>
            </section>

            {/* Section 12: Changes */}
            <section className={styles.section}>
              <h2>12. {t('terms.sections.changes.title')}</h2>
              <p>{t('terms.sections.changes.text')}</p>
            </section>

            {/* Section 13: Contact */}
            <section className={styles.section}>
              <h2>13. {t('terms.sections.contact.title')}</h2>
              <p>{t('terms.sections.contact.intro')}</p>
              <div className={styles.contactInfo}>
                <p><strong>BeSync B.V.</strong></p>
                <p>Email: <a href="mailto:legal@besync.app">legal@besync.app</a></p>
                <p>Address: Amsterdam, Netherlands</p>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>© {new Date().getFullYear()} BeSync. {t('allRightsReserved')}</p>
      </footer>
    </div>
  )
}
