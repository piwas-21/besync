import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './Footer.module.css'

// Helper to save scroll position before navigating to legal pages
const saveScrollPosition = () => {
  sessionStorage.setItem('besync-scroll-position', String(window.scrollY))
}

export default function Footer() {
  const { t } = useTranslation('landing')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  // Sync theme with document
  useEffect(() => {
    const updateTheme = () => {
      const currentTheme = document.documentElement.getAttribute('data-theme') as 'dark' | 'light'
      setTheme(currentTheme || 'dark')
    }
    updateTheme()
    
    // Watch for theme changes
    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const socialLinks = [
    { name: 'Instagram', url: 'https://instagram.com/BeSyncdating', label: 'IG' },
    { name: 'X (Twitter)', url: 'https://twitter.com/BeSyncdating', label: 'X' },
    { name: 'LinkedIn', url: 'https://linkedin.com/company/BeSyncdating', label: 'LI' },
  ]

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.content}>
          {/* Brand */}
          <div className={styles.brand}>
            <span className={styles.logo}>
              <img 
                src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'} 
                alt="BeSync" 
                className={styles.logoIcon} 
              />
              <span>BeSync</span>
            </span>
            <p className={styles.tagline}>{t('footer.tagline')}</p>
          </div>

          {/* Links - onClick saves scroll position before navigation */}
          <nav className={styles.links} aria-label="Footer navigation">
            <a href="/privacy" onClick={saveScrollPosition}>{t('footer.links.privacy')}</a>
            <a href="/terms" onClick={saveScrollPosition}>{t('footer.links.terms')}</a>
            <a href="/contact" onClick={saveScrollPosition}>{t('footer.links.contact')}</a>
          </nav>

          {/* Social */}
          <div className={styles.social}>
            {socialLinks.map((link) => (
              <a
                key={link.name}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.name}
                className={styles.socialLink}
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <div className={styles.bottom}>
          <p>{t('footer.copyright', { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  )
}
