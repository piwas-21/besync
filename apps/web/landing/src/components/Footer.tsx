import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/config'
import styles from './Footer.module.css'

// Helper to save scroll position before navigating to legal pages
const saveScrollPosition = () => {
  sessionStorage.setItem('besync-scroll-position', String(window.scrollY))
}

export default function Footer() {
  const { t, i18n } = useTranslation(['landing', 'common'])
  const [, setTheme] = useState<'dark' | 'light'>('dark')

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

  // Language change handler
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLang = e.target.value as SupportedLanguage
    i18n.changeLanguage(newLang)
    localStorage.setItem('besync-language', newLang)
  }

  // Social links with SVG icons
  const socialLinks = [
    { 
      name: 'Instagram', 
      url: 'https://instagram.com/BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={styles.socialIcon}>
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1.5" />
        </svg>
      )
    },
    { 
      name: 'X', 
      url: 'https://twitter.com/BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={styles.socialIcon}>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      )
    },
    { 
      name: 'TikTok', 
      url: 'https://tiktok.com/@BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={styles.socialIcon}>
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      )
    },
    { 
      name: 'LinkedIn', 
      url: 'https://linkedin.com/company/BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={styles.socialIcon}>
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      )
    },
  ]

  const productLinks = [
    { label: t('footer.links.features', 'Features'), href: '/features' },
    { label: t('footer.links.blog', 'Blog'), href: '/blog' },
    { label: t('footer.links.pricing', 'Pricing'), href: '/#pricing' },
    { label: t('footer.links.waitlist', 'Waitlist'), href: '/#cta', isNew: true },
  ]

  const companyLinks = [
    { label: t('footer.links.about', 'About'), href: '/about' },
    { label: t('footer.links.contact', 'Contact'), href: '/contact' },
    { label: t('footer.links.careers', 'Careers'), href: '/careers' },
  ]

  const legalLinks = [
    { label: t('footer.links.privacy', 'Privacy'), href: '/privacy' },
    { label: t('footer.links.terms', 'Terms'), href: '/terms' },
    { label: t('footer.links.cookies', 'Cookies'), href: '/cookies' },
  ]

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Main Grid */}
        <div className={styles.mainGrid}>
          {/* Brand Column */}
          <div className={styles.brandColumn}>
            {/* Brand Name - Gradient */}
            <span className={styles.brandName}>BeSync</span>
            
            {/* Status Badge - Under BeSync, gradient text, pulse wave dot */}
            <div className={styles.statusBadge}>
              <span className={styles.statusDotWrapper}>
                <span className={styles.statusDot} />
                <span className={styles.statusWave} />
                <span className={styles.statusWave2} />
              </span>
              <span className={styles.statusText}>
                {t('footer.status', 'Launching Soon')}
              </span>
            </div>

            {/* Social Icons - Below Launching Soon */}
            <div className={styles.brandSocialRow}>
              {socialLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.name}
                  className={styles.brandSocialLink}
                >
                  {link.icon}
                </a>
              ))}
            </div>

            {/* QR Code Section - Bumble style large card */}
            <div className={styles.qrSection}>
              <div className={styles.qrCode}>
                <svg viewBox="0 0 100 100" className={styles.qrCodeSvg}>
                  <rect fill="white" width="100" height="100" rx="4" />
                  <path fill="black" d="M10,10h30v30h-30zM15,15h20v20h-20zM20,20h10v10h-10z" />
                  <path fill="black" d="M60,10h30v30h-30zM65,15h20v20h-20zM70,20h10v10h-10z" />
                  <path fill="black" d="M10,60h30v30h-30zM15,65h20v20h-20zM20,70h10v10h-10z" />
                  <path fill="black" d="M45,10h5v5h-5zM50,15h5v5h-5zM45,20h5v5h-5zM55,10h5v5h-5z" />
                  <path fill="black" d="M45,45h10v10h-10zM60,45h10v10h-10zM75,45h10v10h-10z" />
                  <path fill="black" d="M45,60h5v5h-5zM55,65h5v5h-5zM65,60h5v10h-5zM75,70h15v5h-15z" />
                  <path fill="black" d="M60,80h10v10h-10zM75,75h15v5h-15zM80,85h10v5h-10z" />
                </svg>
              </div>
              <span className={styles.qrLabel}>
                {t('footer.qr.label', 'Scan the QR code to get the BeSync app')}
              </span>
            </div>
          </div>

          {/* Product Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.product', 'Product')}
            </span>
            <nav className={styles.linkColumnList}>
              {productLinks.map((link) => (
                <a 
                  key={link.href} 
                  href={link.href} 
                  className={styles.linkItem}
                  onClick={saveScrollPosition}
                >
                  {link.isNew ? (
                    <span className={styles.linkItemBadge}>
                      {link.label}
                      <span className={styles.newBadge}>New</span>
                    </span>
                  ) : (
                    link.label
                  )}
                </a>
              ))}
            </nav>
          </div>

          {/* Company Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.company', 'Company')}
            </span>
            <nav className={styles.linkColumnList}>
              {companyLinks.map((link) => (
                <a 
                  key={link.href} 
                  href={link.href} 
                  className={styles.linkItem}
                  onClick={saveScrollPosition}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          {/* Legal Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.legal', 'Legal')}
            </span>
            <nav className={styles.linkColumnList}>
              {legalLinks.map((link) => (
                <a 
                  key={link.href} 
                  href={link.href} 
                  className={styles.linkItem}
                  onClick={saveScrollPosition}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {/* Bottom Bar - Made in NL | Copyright | Language */}
        <div className={styles.bottomBar}>
          {/* Made in Netherlands Badge - Left */}
          <div className={styles.madeInBadge}>
            <span className={styles.nlFlag}>🇳🇱</span>
            <span className={styles.madeInText}>Made in Netherlands</span>
          </div>

          {/* Copyright - Center */}
          <p className={styles.copyright}>
            © {new Date().getFullYear()} BeSync. All rights reserved.
          </p>

          {/* Language Selector - Right */}
          <div className={styles.languageWrapper}>
            <select 
              value={i18n.language}
              onChange={handleLanguageChange}
              className={styles.languageSelect}
              aria-label="Select language"
            >
              {supportedLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {languageNames[lang]}
                </option>
              ))}
            </select>
            <div className={styles.languageButton} aria-hidden="true">
              <svg className={styles.languageIcon} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>{i18n.language.toUpperCase()}</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
