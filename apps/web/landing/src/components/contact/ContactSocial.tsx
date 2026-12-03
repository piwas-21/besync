import { useTranslation } from 'react-i18next'
import styles from './ContactSocial.module.css'

const socialLinks = [
  { icon: '📸', name: 'Instagram', handle: '@BeSyncdating', url: 'https://instagram.com/BeSyncdating' },
  { icon: '𝕏', name: 'X (Twitter)', handle: '@BeSyncdating', url: 'https://twitter.com/BeSyncdating' },
  { icon: '💼', name: 'LinkedIn', handle: 'BeSync', url: 'https://linkedin.com/company/BeSyncdating' },
]

export default function ContactSocial() {
  const { t } = useTranslation('legal')

  return (
    <section className={styles.socialSection}>
      <h2 className={styles.socialTitle}>
        {t('contact.social.title', 'Follow Us')}
      </h2>
      <p className={styles.socialSubtitle}>
        {t('contact.social.subtitle', 'Stay updated on our journey')}
      </p>
      <div className={styles.socialGrid}>
        {socialLinks.map((link, index) => (
          <a
            key={index}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.socialCard}
          >
            <span className={styles.socialIcon}>{link.icon}</span>
            <div className={styles.socialInfo}>
              <span className={styles.socialName}>{link.name}</span>
              <span className={styles.socialHandle}>{link.handle}</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}
