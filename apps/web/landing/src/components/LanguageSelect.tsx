import { useTranslation } from 'react-i18next'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/languages'

interface LanguageSelectProps {
  className: string
  ariaLabel: string
}

const isSupportedLanguage = (value: string): value is SupportedLanguage =>
  (supportedLanguages as readonly string[]).includes(value)

/**
 * Native language picker. i18next's language detector remembers the choice in localStorage
 * (see i18n/config.ts), so nothing is written here.
 */
export default function LanguageSelect({ className, ariaLabel }: Readonly<LanguageSelectProps>) {
  const { i18n } = useTranslation('common')

  // Accept only supported language codes; anything else is ignored.
  const changeLanguage = (value: string) => {
    if (!isSupportedLanguage(value)) return
    void i18n.changeLanguage(value)
  }

  return (
    <select
      value={i18n.language}
      onChange={(e) => changeLanguage(e.target.value)}
      className={className}
      aria-label={ariaLabel}
    >
      {supportedLanguages.map((lang) => (
        <option key={lang} value={lang}>
          {languageNames[lang]}
        </option>
      ))}
    </select>
  )
}
