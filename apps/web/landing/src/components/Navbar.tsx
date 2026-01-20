import { useTranslation } from 'react-i18next'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/config'
import styles from './Navbar.module.css'

interface NavbarProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
}

export default function Navbar({ theme, onThemeToggle }: NavbarProps) {
  const { t, i18n } = useTranslation('common')
  
  const changeLanguage = (lang: SupportedLanguage) => {
    i18n.changeLanguage(lang)
    localStorage.setItem('besync-language', lang)
  }

  return (
    <nav className={styles.navbar}>
      <div className={styles.container}>
        {/* Logo */}
        <a href="/" className={styles.logo}>
          <img 
            src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'} 
            alt="BeSync Logo" 
            className={styles.logoIcon}
          />
          <span className={styles.logoText}>BeSync</span>
        </a>
        
        {/* Navigation Links */}
        <ul className={styles.navLinks}>
          <li><a href="#manifesto">{t('nav.manifesto')}</a></li>
          <li><a href="#features">{t('nav.features')}</a></li>
          <li><a href="#pricing">{t('nav.pricing')}</a></li>
          <li><a href="#faq">{t('nav.faq')}</a></li>
        </ul>
        
        {/* Controls - Unified Cluster */}
        <div className={styles.controlCluster}>
          {/* Language Selector */}
          <div className={styles.languageWrapper}>
            <select 
              value={i18n.language}
              onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
              className={styles.languageSelect}
              aria-label={t('language.select')}
            >
              {supportedLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {languageNames[lang]}
                </option>
              ))}
            </select>
            <div className={styles.languageButton} aria-hidden="true">
              <svg className={styles.icon} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>{i18n.language.toUpperCase()}</span>
            </div>
          </div>

          <div className={styles.divider} />
          
          {/* Theme Toggle */}
          <button 
            onClick={onThemeToggle}
            className={styles.themeToggle}
            aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
          >
            {theme === 'dark' ? (
              // Sun Icon
              <svg className={styles.icon} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              // Moon Icon
              <svg className={styles.icon} viewBox="0 0 24 24">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
          
          {/* CTA Button */}
          <a href="#cta" className={styles.ctaButton}>
            {t('nav.joinWaitlist')}
          </a>
        </div>
      </div>
    </nav>
  )
}
