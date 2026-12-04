import { useTranslation } from 'react-i18next'
import { supportedLanguages, languageNames, type SupportedLanguage } from '../i18n/config'

interface LanguageSelectProps {
  className: string
  ariaLabel: string
}

/** Native language picker: switches i18next and remembers the choice. */
export default function LanguageSelect({ className, ariaLabel }: Readonly<LanguageSelectProps>) {
  const { i18n } = useTranslation('common')

  const changeLanguage = (lang: SupportedLanguage) => {
    i18n.changeLanguage(lang)
    localStorage.setItem('besync-language', lang)
  }

  return (
    <select
      value={i18n.language}
      onChange={(e) => changeLanguage(e.target.value as SupportedLanguage)}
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
