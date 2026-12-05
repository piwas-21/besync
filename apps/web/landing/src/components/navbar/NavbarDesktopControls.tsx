import { useTranslation } from 'react-i18next'
import LanguageSelect from '../LanguageSelect'
import { CloseIcon, GlobeIcon, ThemeIcon } from '../icons/UiIcons'
import controlsStyles from '../NavbarControls.module.css'

interface NavbarDesktopControlsProps {
  theme: 'dark' | 'light'
  onThemeToggle: () => void
  isLegalPage: boolean
  onClosePage: () => void
}

/** Desktop control cluster: language, theme toggle and the CTA or close button. */
export default function NavbarDesktopControls({
  theme,
  onThemeToggle,
  isLegalPage,
  onClosePage,
}: Readonly<NavbarDesktopControlsProps>) {
  const { t, i18n } = useTranslation('common')

  return (
    <div className={controlsStyles.controlCluster}>
      {/* Language Selector */}
      <div className={controlsStyles.languageWrapper}>
        <LanguageSelect className={controlsStyles.languageSelect} ariaLabel={t('language.select')} />
        <div className={controlsStyles.languageButton} aria-hidden="true">
          <GlobeIcon className={controlsStyles.icon} />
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
        <ThemeIcon theme={theme} className={controlsStyles.icon} />
      </button>

      {/* Close Button for Legal Pages OR CTA Button */}
      {isLegalPage ? (
        <button
          onClick={onClosePage}
          className={controlsStyles.closePageButton}
          aria-label="Close page"
        >
          <CloseIcon className={controlsStyles.closePageIcon} />
        </button>
      ) : (
        <a href="/#cta" className={controlsStyles.ctaButton}>
          {t('nav.joinWaitlist')}
        </a>
      )}
    </div>
  )
}
