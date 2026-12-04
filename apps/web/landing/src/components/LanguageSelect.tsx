import { useTranslation } from 'react-i18next'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/config'

interface LanguageSelectProps {
  className: string
  ariaLabel: string
}

const isSupportedLanguage = (value: string): value is SupportedLanguage =>
  (supportedLanguages as readonly string[]).includes(value)

/** Native language picker: switches i18next and remembers the choice. */
export default function LanguageSelect({ className, ariaLabel }: Readonly<LanguageSelectProps>) {
  const { i18n } = useTranslation('common')

  // Accept only supported language codes; anything else is ignored.
  const changeLanguage = (value: string) => {
    if (!isSupportedLanguage(value)) return
    i18n.changeLanguage(value)
    localStorage.setItem('besync-language', value)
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
