import { useTranslation } from 'react-i18next'
import LanguageSelect from '../LanguageSelect'
import { CloseIcon, GlobeIcon, ThemeIcon } from '../icons/UiIcons'
import { SocialLinkList } from '../icons/SocialLinks'
import controlsStyles from '../NavbarControls.module.css'
import drawerStyles from '../NavbarDrawer.module.css'
import extrasStyles from '../NavbarDrawerExtras.module.css'

interface NavItem {
  href: string
  label: string
}

interface NavbarDrawerProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
  isOpen: boolean
  onClose: () => void
  navItems: readonly NavItem[]
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void
}

/** Mobile slide-in drawer with navigation, language, contact and social links. */
export default function NavbarDrawer({
  theme,
  onThemeToggle,
  isOpen,
  onClose,
  navItems,
  onNavClick,
}: Readonly<NavbarDrawerProps>) {
  const { t } = useTranslation('common')

  return (
    <div
      className={`${drawerStyles.mobileDrawer} ${isOpen ? drawerStyles.drawerOpen : ''}`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        className={drawerStyles.drawerBackdrop}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Content */}
      <div className={drawerStyles.drawerContent}>
        {/* Drawer Header */}
        <div className={drawerStyles.drawerHeader}>
          <button
            className={drawerStyles.closeButton}
            onClick={onClose}
            aria-label="Close menu"
          >
            <CloseIcon className={drawerStyles.closeIcon} />
          </button>

          <a href="/" className={drawerStyles.drawerLogo} onClick={onClose}>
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
            <ThemeIcon theme={theme} className={controlsStyles.icon} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className={drawerStyles.drawerNav}>
          {navItems.map((item, index) => (
            <a
              key={item.href}
              href={item.href}
              className={drawerStyles.drawerNavItem}
              onClick={(e) => onNavClick(e, item.href)}
              style={{ transitionDelay: `${100 + index * 50}ms` }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Language Selector in Drawer */}
        <div className={extrasStyles.drawerLanguage}>
          <div className={extrasStyles.drawerLanguageWrapper}>
            <GlobeIcon className={extrasStyles.icon} />
            <LanguageSelect className={extrasStyles.drawerLanguageSelect} ariaLabel={t('language.select')} />
          </div>
        </div>

        {/* Drawer Footer */}
        <div className={extrasStyles.drawerFooter}>
          <a
            href="/contact"
            className={extrasStyles.drawerContactLink}
            onClick={onClose}
          >
            Contact
          </a>
          <div className={extrasStyles.drawerSocial}>
            <SocialLinkList
              linkClassName={extrasStyles.drawerSocialLink}
              iconClassName={extrasStyles.socialIcon}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
