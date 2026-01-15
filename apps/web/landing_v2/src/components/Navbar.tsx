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
          <span className={styles.logoText}>BeSync</span>
        </a>
        
        {/* Navigation Links */}
        <ul className={styles.navLinks}>
          <li><a href="#manifesto">{t('nav.manifesto')}</a></li>
          <li><a href="#features">{t('nav.features')}</a></li>
          <li><a href="#pricing">{t('nav.pricing')}</a></li>
          <li><a href="#faq">{t('nav.faq')}</a></li>
        </ul>
        
        {/* Controls */}
        <div className={styles.controls}>
          {/* Language Selector */}
          <div className={styles.languageSelector}>
            <select 
              value={i18n.language}
              onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
              className={styles.select}
              aria-label={t('language.select')}
            >
              {supportedLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {languageNames[lang]}
                </option>
              ))}
            </select>
          </div>
          
          {/* Theme Toggle */}
          <button 
            onClick={onThemeToggle}
            className={styles.themeToggle}
            aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          
          {/* CTA Button */}
          <a href="#waitlist" className={styles.ctaButton}>
            {t('nav.joinWaitlist')}
          </a>
        </div>
      </div>
    </nav>
  )
}
