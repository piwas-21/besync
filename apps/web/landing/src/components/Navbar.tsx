import { useTranslation } from 'react-i18next'
import styles from './Navbar.module.css'
import NavbarDesktopControls from './navbar/NavbarDesktopControls'
import NavbarMobileControls from './navbar/NavbarMobileControls'
import NavbarDrawer from './navbar/NavbarDrawer'
import { useNavbarMenu } from './navbar/useNavbarMenu'

interface NavbarProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
  onMobileMenuChange?: (isOpen: boolean) => void
}

export default function Navbar({ theme, onThemeToggle, onMobileMenuChange }: Readonly<NavbarProps>) {
  const { t } = useTranslation('common')
  const { isMenuOpen, isLegalPage, closeMenu, toggleMenu, handleCloseLegalPage, handleNavClick } =
    useNavbarMenu(onMobileMenuChange)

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
            {navItems.map((item) => (
              <li key={item.href}><a href={item.href}>{item.label}</a></li>
            ))}
          </ul>
          <NavbarDesktopControls
            theme={theme}
            onThemeToggle={onThemeToggle}
            isLegalPage={isLegalPage}
            onClosePage={handleCloseLegalPage}
          />
          <NavbarMobileControls
            theme={theme}
            onThemeToggle={onThemeToggle}
            isLegalPage={isLegalPage}
            onClosePage={handleCloseLegalPage}
            isMenuOpen={isMenuOpen}
            onMenuToggle={toggleMenu}
          />
        </div>
      </nav>

      {/* Mobile Drawer Overlay - Only shown on non-legal pages */}
      {!isLegalPage && (
        <NavbarDrawer
          theme={theme}
          onThemeToggle={onThemeToggle}
          isOpen={isMenuOpen}
          onClose={closeMenu}
          navItems={navItems}
          onNavClick={handleNavClick}
        />
      )}
    </>
  )
}
