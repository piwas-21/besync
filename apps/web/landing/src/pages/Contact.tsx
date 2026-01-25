import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import styles from './LegalPage.module.css'

export default function Contact() {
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

  const contactCards = [
    {
      icon: '📧',
      status: 'active',
      title: t('contact.cards.general.title'),
      description: t('contact.cards.general.description'),
      email: 'admin@besync.app',
      active: true,
    },
    {
      icon: '🛡️',
      status: 'coming',
      title: t('contact.cards.privacy.title'),
      description: t('contact.cards.privacy.description'),
      email: 'privacy@besync.app',
      active: false,
    },
    {
      icon: '💼',
      status: 'coming',
      title: t('contact.cards.business.title'),
      description: t('contact.cards.business.description'),
      email: 'press@besync.app',
      active: false,
    },
    {
      icon: '🚨',
      status: 'coming',
      title: t('contact.cards.safety.title'),
      description: t('contact.cards.safety.description'),
      email: 'safety@besync.app',
      active: false,
    },
  ]

  const socialLinks = [
    { icon: '📸', name: 'Instagram', handle: '@BeSyncdating', url: 'https://instagram.com/BeSyncdating' },
    { icon: '𝕏', name: 'X (Twitter)', handle: '@BeSyncdating', url: 'https://twitter.com/BeSyncdating' },
    { icon: '💼', name: 'LinkedIn', handle: '@BeSyncdating', url: 'https://linkedin.com/company/BeSyncdating' },
  ]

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
            <h1>{t('contact.title')}</h1>
            <p className={styles.updated}>{t('contact.subtitle')}</p>
          </header>

          {/* Contact Cards Grid */}
          <div className={styles.contactGrid}>
            {contactCards.map((card, index) => (
              <div 
                key={index} 
                className={`${styles.contactCard} ${card.active ? styles.active : styles.inactive}`}
              >
                <span className={styles.cardIcon}>{card.icon}</span>
                <span className={`${styles.cardStatus} ${card.active ? styles.statusActive : styles.statusComing}`}>
                  {card.active ? t('contact.status.active') : t('contact.status.comingSoon')}
                </span>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
                {card.active ? (
                  <a href={`mailto:${card.email}`} className={styles.contactLink}>
                    {card.email}
                  </a>
                ) : (
                  <span className={styles.contactLinkDisabled}>{card.email}</span>
                )}
              </div>
            ))}
          </div>

          {/* Office Info */}
          <section className={styles.officeSection}>
            <h2>{t('contact.office.title')}</h2>
            <div className={styles.officeInfo}>
              <p><strong>BeSync B.V.</strong></p>
              <p>Amsterdam, Netherlands 🇳🇱</p>
              <p className={styles.officeNote}>{t('contact.office.note')}</p>
            </div>
          </section>

          {/* Social Links */}
          <section className={styles.socialSection}>
            <h2>{t('contact.social.title')}</h2>
            <p>{t('contact.social.subtitle')}</p>
            <div className={styles.socialLinks}>
              {socialLinks.map((link, index) => (
                <a
                  key={index}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.socialLinkLarge}
                >
                  <span className={styles.socialIcon}>{link.icon}</span>
                  <span className={styles.socialName}>{link.name}</span>
                  <span className={styles.socialHandle}>{link.handle}</span>
                </a>
              ))}
            </div>
          </section>

          {/* Response Time */}
          <div className={styles.responseTime}>
            <p>💬 {t('contact.responseTime')}</p>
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
