import { useTranslation } from 'react-i18next'
import LanguageSelect from '../LanguageSelect'
import { CloseIcon, GlobeIcon, ThemeIcon } from '../icons/UiIcons'
import controlsStyles from '../NavbarControls.module.css'
import mobileStyles from '../NavbarMobile.module.css'

interface NavbarMobileControlsProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
  isLegalPage: boolean
  onClosePage: () => void
  isMenuOpen: boolean
  onMenuToggle: () => void
}

/** Mobile controls: language, theme toggle and the hamburger or close button. */
export default function NavbarMobileControls({
  theme,
  onThemeToggle,
  isLegalPage,
  onClosePage,
  isMenuOpen,
  onMenuToggle,
}: Readonly<NavbarMobileControlsProps>) {
  const { t } = useTranslation('common')

  return (
    <div className={mobileStyles.mobileControls}>
      {/* Language Selector (Mobile) */}
      <div className={mobileStyles.mobileLanguageWrapper}>
        <LanguageSelect className={controlsStyles.languageSelect} ariaLabel={t('language.select')} />
        <div className={mobileStyles.mobileLanguageButton} aria-hidden="true">
          <GlobeIcon className={controlsStyles.icon} />
        </div>
      </div>

      <div className={mobileStyles.mobileDivider} />

      {/* Theme Toggle (Mobile) */}
      <button
        onClick={onThemeToggle}
        className={mobileStyles.mobileThemeToggle}
        aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
      >
        <ThemeIcon theme={theme} className={controlsStyles.icon} />
      </button>

      {/* Close Button (Legal Pages) OR Hamburger Button (Other Pages) */}
      {isLegalPage ? (
        <button
          className={mobileStyles.mobileCloseButton}
          onClick={onClosePage}
          aria-label="Close page"
        >
          <CloseIcon className={mobileStyles.mobileCloseIcon} />
        </button>
      ) : (
        <button
          className={`${mobileStyles.hamburgerButton} ${isMenuOpen ? mobileStyles.hamburgerOpen : ''}`}
          onClick={onMenuToggle}
          aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isMenuOpen}
        >
          <span className={mobileStyles.hamburgerLine} />
          <span className={mobileStyles.hamburgerLine} />
          <span className={mobileStyles.hamburgerLine} />
        </button>
      )}
    </div>
  )
}
