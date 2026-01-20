import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import styles from './LegalPage.module.css'

export default function Privacy() {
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
            <h1>{t('privacy.title')}</h1>
            <p className={styles.updated}>{t('privacy.lastUpdated')}</p>
          </header>

          <div className={styles.content}>
            {/* Section 1: Introduction */}
            <section className={styles.section}>
              <h2>1. {t('privacy.sections.intro.title')}</h2>
              <p>{t('privacy.sections.intro.p1')}</p>
              <p>{t('privacy.sections.intro.p2')}</p>
            </section>

            {/* Section 2: Information We Collect */}
            <section className={styles.section}>
              <h2>2. {t('privacy.sections.collect.title')}</h2>
              <h3>2.1 {t('privacy.sections.collect.provided.title')}</h3>
              <ul>
                <li><strong>{t('privacy.sections.collect.provided.account.label')}</strong> {t('privacy.sections.collect.provided.account.text')}</li>
                <li><strong>{t('privacy.sections.collect.provided.profile.label')}</strong> {t('privacy.sections.collect.provided.profile.text')}</li>
                <li><strong>{t('privacy.sections.collect.provided.comms.label')}</strong> {t('privacy.sections.collect.provided.comms.text')}</li>
                <li><strong>{t('privacy.sections.collect.provided.payment.label')}</strong> {t('privacy.sections.collect.provided.payment.text')}</li>
                <li><strong>{t('privacy.sections.collect.provided.verification.label')}</strong> {t('privacy.sections.collect.provided.verification.text')}</li>
              </ul>

              <h3>2.2 {t('privacy.sections.collect.auto.title')}</h3>
              <ul>
                <li>{t('privacy.sections.collect.auto.device')}</li>
                <li>{t('privacy.sections.collect.auto.log')}</li>
                <li>{t('privacy.sections.collect.auto.location')}</li>
                <li>{t('privacy.sections.collect.auto.usage')}</li>
              </ul>
            </section>

            {/* Section 3: How We Use */}
            <section className={styles.section}>
              <h2>3. {t('privacy.sections.use.title')}</h2>
              <p>{t('privacy.sections.use.intro')}</p>
              <ul>
                <li>{t('privacy.sections.use.items.provide')}</li>
                <li>{t('privacy.sections.use.items.match')}</li>
                <li>{t('privacy.sections.use.items.process')}</li>
                <li>{t('privacy.sections.use.items.communicate')}</li>
                <li>{t('privacy.sections.use.items.safety')}</li>
                <li>{t('privacy.sections.use.items.improve')}</li>
                <li>{t('privacy.sections.use.items.legal')}</li>
              </ul>
            </section>

            {/* Section 4: Data Sharing */}
            <section className={styles.section}>
              <h2>4. {t('privacy.sections.sharing.title')}</h2>
              <p>{t('privacy.sections.sharing.intro')}</p>
              <ul>
                <li><strong>{t('privacy.sections.sharing.users.label')}</strong> {t('privacy.sections.sharing.users.text')}</li>
                <li><strong>{t('privacy.sections.sharing.providers.label')}</strong> {t('privacy.sections.sharing.providers.text')}</li>
                <li><strong>{t('privacy.sections.sharing.legal.label')}</strong> {t('privacy.sections.sharing.legal.text')}</li>
              </ul>
            </section>

            {/* Section 5: Your Rights (GDPR) */}
            <section className={styles.section}>
              <h2>5. {t('privacy.sections.rights.title')}</h2>
              <p>{t('privacy.sections.rights.intro')}</p>
              <ul>
                <li><strong>{t('privacy.sections.rights.access.label')}</strong> {t('privacy.sections.rights.access.text')}</li>
                <li><strong>{t('privacy.sections.rights.rectification.label')}</strong> {t('privacy.sections.rights.rectification.text')}</li>
                <li><strong>{t('privacy.sections.rights.erasure.label')}</strong> {t('privacy.sections.rights.erasure.text')}</li>
                <li><strong>{t('privacy.sections.rights.portability.label')}</strong> {t('privacy.sections.rights.portability.text')}</li>
                <li><strong>{t('privacy.sections.rights.object.label')}</strong> {t('privacy.sections.rights.object.text')}</li>
                <li><strong>{t('privacy.sections.rights.withdraw.label')}</strong> {t('privacy.sections.rights.withdraw.text')}</li>
              </ul>
              <p>{t('privacy.sections.rights.contact')}</p>
            </section>

            {/* Section 6: Data Retention */}
            <section className={styles.section}>
              <h2>6. {t('privacy.sections.retention.title')}</h2>
              <p>{t('privacy.sections.retention.text')}</p>
            </section>

            {/* Section 7: Security */}
            <section className={styles.section}>
              <h2>7. {t('privacy.sections.security.title')}</h2>
              <p>{t('privacy.sections.security.intro')}</p>
              <ul>
                <li>{t('privacy.sections.security.ssl')}</li>
                <li>{t('privacy.sections.security.encryption')}</li>
                <li>{t('privacy.sections.security.audits')}</li>
                <li>{t('privacy.sections.security.access')}</li>
              </ul>
            </section>

            {/* Section 8: Cookies */}
            <section className={styles.section}>
              <h2>8. {t('privacy.sections.cookies.title')}</h2>
              <p>{t('privacy.sections.cookies.text')}</p>
            </section>

            {/* Section 9: Children's Privacy */}
            <section className={styles.section}>
              <h2>9. {t('privacy.sections.children.title')}</h2>
              <p>{t('privacy.sections.children.text')}</p>
            </section>

            {/* Section 10: Changes */}
            <section className={styles.section}>
              <h2>10. {t('privacy.sections.changes.title')}</h2>
              <p>{t('privacy.sections.changes.text')}</p>
            </section>

            {/* Section 11: Contact */}
            <section className={styles.section}>
              <h2>11. {t('privacy.sections.contact.title')}</h2>
              <p>{t('privacy.sections.contact.intro')}</p>
              <div className={styles.contactInfo}>
                <p><strong>BeSync B.V.</strong></p>
                <p>Email: <a href="mailto:privacy@besync.app">privacy@besync.app</a></p>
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
