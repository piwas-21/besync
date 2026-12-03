import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/config'
import styles from './Navbar.module.css'
import controlsStyles from './NavbarControls.module.css'
import mobileStyles from './NavbarMobile.module.css'
import drawerStyles from './NavbarDrawer.module.css'
import extrasStyles from './NavbarDrawerExtras.module.css'

interface NavbarProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
  onMobileMenuChange?: (isOpen: boolean) => void
}

// Pages that should show close button (X) instead of CTA
// Includes all dedicated pages that aren't the main landing page
const CLOSEABLE_PAGES = [
  '/privacy', '/terms', '/contact', '/about', '/careers', '/cookies',
  '/features', '/blog', '/unsubscribe'
]

// Check if path starts with /blog (for individual posts)
const isCloseablePage = (pathname: string) => {
  return CLOSEABLE_PAGES.includes(pathname) || pathname.startsWith('/blog/')
}

export default function Navbar({ theme, onThemeToggle, onMobileMenuChange }: NavbarProps) {
  const { t, i18n } = useTranslation('common')
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  
  // Check if current page is a closeable page (shows X button)
  const isLegalPage = isCloseablePage(location.pathname)
  
  // Notify parent component when mobile menu state changes
  useEffect(() => {
    onMobileMenuChange?.(isMenuOpen)
  }, [isMenuOpen, onMobileMenuChange])
  
  const changeLanguage = (lang: SupportedLanguage) => {
    i18n.changeLanguage(lang)
    localStorage.setItem('besync-language', lang)
  }

  // Handle close/back for legal pages
  const handleCloseLegalPage = useCallback(() => {
    // Set flag to tell App.tsx to restore scroll position
    sessionStorage.setItem('besync-restore-scroll', 'true')
    
    // Navigate to home - App.tsx will handle scroll restoration
    navigate('/')
  }, [navigate])

  // Close menu on escape key (or close legal page)
  const handleEscapeKey = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (isLegalPage) {
        handleCloseLegalPage()
      } else if (isMenuOpen) {
        setIsMenuOpen(false)
      }
    }
  }, [isMenuOpen, isLegalPage, handleCloseLegalPage])

  // Body scroll lock when drawer is open
  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    
    document.addEventListener('keydown', handleEscapeKey)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleEscapeKey)
    }
  }, [isMenuOpen, handleEscapeKey])

  // Close drawer and scroll to section
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('#') || href.startsWith('/#')) {
      e.preventDefault()
      setIsMenuOpen(false)
      
      const hash = href.includes('#') ? href.split('#')[1] : ''
      
      // If on legal page, navigate home first
      if (isLegalPage) {
        navigate('/')
        setTimeout(() => {
          const element = document.querySelector(`#${hash}`)
          element?.scrollIntoView({ behavior: 'smooth' })
        }, 100)
      } else {
        // Wait for drawer close animation, then scroll
        setTimeout(() => {
          const element = document.querySelector(`#${hash}`)
          element?.scrollIntoView({ behavior: 'smooth' })
        }, 150)
      }
    } else {
      setIsMenuOpen(false)
    }
  }

  const socialLinks = [
    { 
      name: 'Instagram', 
      url: 'https://instagram.com/BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={extrasStyles.socialIcon} aria-hidden="true">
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
        <svg viewBox="0 0 24 24" className={extrasStyles.socialIcon} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      )
    },
    { 
      name: 'TikTok', 
      url: 'https://tiktok.com/@BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={extrasStyles.socialIcon} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      )
    },
    { 
      name: 'LinkedIn', 
      url: 'https://linkedin.com/company/BeSyncdating',
      icon: (
        <svg viewBox="0 0 24 24" className={extrasStyles.socialIcon} aria-hidden="true">
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      )
    },
  ]

  // Navigation items ordered by user journey priority:
  // 1. Manifesto - Brand story & values (emotional hook)
  // 2. Features - What the product offers
  // 3. Pricing - Cost information
  // 4. Blog - Content & thought leadership
  // 5. About - Company info (secondary)
  const navItems = [
    { href: '/#manifesto', label: t('nav.manifesto') },
    { href: '/features', label: t('nav.features') },
    { href: '/#pricing', label: t('nav.pricing') },
    { href: '/blog', label: t('nav.blog', 'Blog') },
    { href: '/about', label: t('nav.about') },
  ]

  return (
    <>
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
          {/* Desktop Navigation Links */}
          <ul className={styles.navLinks}>
            <li><a href="/#manifesto">{t('nav.manifesto')}</a></li>
            <li><a href="/features">{t('nav.features')}</a></li>
            <li><a href="/#pricing">{t('nav.pricing')}</a></li>
            <li><a href="/blog">{t('nav.blog', 'Blog')}</a></li>
            <li><a href="/about">{t('nav.about')}</a></li>
          </ul>
          {/* Desktop Controls - Unified Cluster */}
          <div className={controlsStyles.controlCluster}>
            {/* Language Selector */}
            <div className={controlsStyles.languageWrapper}>
              <select 
                value={i18n.language}
                onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
                className={controlsStyles.languageSelect}
                aria-label={t('language.select')}
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {languageNames[lang]}
                  </option>
                ))}
              </select>
              <div className={controlsStyles.languageButton} aria-hidden="true">
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>{i18n.language.toUpperCase()}</span>
              </div>
            </div>

            <div className={controlsStyles.divider} />
            {/* Theme Toggle */}
            <button 
              onClick={onThemeToggle}
              className={controlsStyles.themeToggle}
              aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
            >
              {theme === 'dark' ? (
                // Sun Icon
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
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
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
            
            {/* Close Button for Legal Pages OR CTA Button */}
            {isLegalPage ? (
              <button 
                onClick={handleCloseLegalPage}
                className={controlsStyles.closePageButton}
                aria-label="Close page"
              >
                <svg viewBox="0 0 24 24" className={controlsStyles.closePageIcon}>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            ) : (
              <a href="/#cta" className={controlsStyles.ctaButton}>
                {t('nav.joinWaitlist')}
              </a>
            )}
          </div>

          {/* Mobile Controls - Language, Theme, Hamburger/Close */}
          <div className={mobileStyles.mobileControls}>
            {/* Language Selector (Mobile) */}
            <div className={mobileStyles.mobileLanguageWrapper}>
              <select 
                value={i18n.language}
                onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
                className={controlsStyles.languageSelect}
                aria-label={t('language.select')}
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {languageNames[lang]}
                  </option>
                ))}
              </select>
              <div className={mobileStyles.mobileLanguageButton} aria-hidden="true">
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </div>
            </div>

            <div className={mobileStyles.mobileDivider} />
            
            {/* Theme Toggle (Mobile) */}
            <button 
              onClick={onThemeToggle}
              className={mobileStyles.mobileThemeToggle}
              aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
            >
              {theme === 'dark' ? (
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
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
                <svg className={controlsStyles.icon} viewBox="0 0 24 24">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            {/* Close Button (Legal Pages) OR Hamburger Button (Other Pages) */}
            {isLegalPage ? (
              <button
                className={mobileStyles.mobileCloseButton}
                onClick={handleCloseLegalPage}
                aria-label="Close page"
              >
                <svg viewBox="0 0 24 24" className={mobileStyles.mobileCloseIcon}>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            ) : (
              <button
                className={`${mobileStyles.hamburgerButton} ${isMenuOpen ? mobileStyles.hamburgerOpen : ''}`}
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={isMenuOpen}
              >
                <span className={mobileStyles.hamburgerLine} />
                <span className={mobileStyles.hamburgerLine} />
                <span className={mobileStyles.hamburgerLine} />
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile Drawer Overlay - Only shown on non-legal pages */}
      {!isLegalPage && (
        <div 
          className={`${drawerStyles.mobileDrawer} ${isMenuOpen ? drawerStyles.drawerOpen : ''}`}
          aria-hidden={!isMenuOpen}
        >
          {/* Backdrop */}
          <div 
            className={drawerStyles.drawerBackdrop}
            onClick={() => setIsMenuOpen(false)}
            aria-hidden="true"
          />
          
          {/* Drawer Content */}
          <div className={drawerStyles.drawerContent}>
            {/* Drawer Header */}
            <div className={drawerStyles.drawerHeader}>
              <button
                className={drawerStyles.closeButton}
                onClick={() => setIsMenuOpen(false)}
                aria-label="Close menu"
              >
                <svg viewBox="0 0 24 24" className={drawerStyles.closeIcon}>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
              
              <a href="/" className={drawerStyles.drawerLogo} onClick={() => setIsMenuOpen(false)}>
                <img 
                  src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'} 
                  alt="BeSync" 
                  className={drawerStyles.drawerLogoIcon}
                />
                <span>BeSync</span>
              </a>

              {/* Theme Toggle in Header */}
              <button 
                onClick={onThemeToggle}
                className={drawerStyles.drawerThemeToggle}
                aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
              >
                {theme === 'dark' ? (
                  <svg className={controlsStyles.icon} viewBox="0 0 24 24">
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
                  <svg className={controlsStyles.icon} viewBox="0 0 24 24">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                )}
              </button>
            </div>

            {/* Navigation Links */}
            <nav className={drawerStyles.drawerNav}>
              {navItems.map((item, index) => (
                <a
                  key={item.href}
                  href={item.href}
                  className={drawerStyles.drawerNavItem}
                  onClick={(e) => handleNavClick(e, item.href)}
                  style={{ transitionDelay: `${100 + index * 50}ms` }}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Language Selector in Drawer */}
            <div className={extrasStyles.drawerLanguage}>
              <div className={extrasStyles.drawerLanguageWrapper}>
                <svg className={extrasStyles.icon} viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <select 
                  value={i18n.language}
                  onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
                  className={extrasStyles.drawerLanguageSelect}
                  aria-label={t('language.select')}
                >
                  {supportedLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {languageNames[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className={extrasStyles.drawerFooter}>
              <a 
                href="/contact" 
                className={extrasStyles.drawerContactLink}
                onClick={() => setIsMenuOpen(false)}
              >
                Contact
              </a>
              <div className={extrasStyles.drawerSocial}>
                {socialLinks.map((link) => (
                  <a
                    key={link.name}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.name}
                    className={extrasStyles.drawerSocialLink}
                  >
                    {link.icon}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
