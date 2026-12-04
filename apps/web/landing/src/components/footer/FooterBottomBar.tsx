import { useTranslation } from 'react-i18next'
import LanguageSelect from '../LanguageSelect'
import { GlobeIcon } from '../icons/UiIcons'
import styles from '../Footer.module.css'

/** Footer bottom bar: Made in NL badge, copyright and language picker. */
export default function FooterBottomBar() {
  const { i18n } = useTranslation(['landing', 'common'])

  return (
    <div className={styles.bottomBar}>
      {/* Made in Netherlands Badge - Left */}
      <div className={styles.madeInBadge}>
        <span className={styles.nlFlag}>🇳🇱</span>
        <span className={styles.madeInText}>Made in Netherlands</span>
      </div>

      {/* Copyright - Center */}
      <p className={styles.copyright}>
        © {new Date().getFullYear()} BeSync. All rights reserved.
      </p>

      {/* Language Selector - Right */}
      <div className={styles.languageWrapper}>
        <LanguageSelect className={styles.languageSelect} ariaLabel="Select language" />
        <div className={styles.languageButton} aria-hidden="true">
          <GlobeIcon className={styles.languageIcon} />
          <span>{i18n.language.toUpperCase()}</span>
        </div>
      </div>
    </div>
  )
}
