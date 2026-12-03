import { useTranslation } from 'react-i18next'
import styles from './ContactInfo.module.css'

export default function ContactInfoCards() {
  const { t } = useTranslation('legal')

  const infoCards = [
    {
      icon: '📧',
      title: t('contact.cards.general.title', 'General Inquiries'),
      text: t('contact.cards.general.description', 'Questions about BeSync? We\'re here to help.'),
      id: 'admin',
      link: 'admin@besync.app',
      active: true,
    },
    {
      icon: '💼',
      title: t('contact.cards.business.title', 'Business & Press'),
      text: t('contact.cards.business.description', 'Partnership and media inquiries.'),
      id: 'press',
      link: 'press@besync.app',
      active: false,
    },
    {
      icon: '🛡️',
      title: t('contact.cards.privacy.title', 'Privacy & Data'),
      text: t('contact.cards.privacy.description', 'GDPR requests and data concerns.'),
      id: 'privacy',
      link: 'privacy@besync.app',
      active: false,
    },
  ]

  return (
    <div className={styles.infoSidebar}>
      {/* Info Cards */}
      {infoCards.map((card) => (
        <div key={card.id} className={`${styles.infoCard} ${!card.active ? styles.infoCardInactive : ''}`}>
          <div className={styles.infoCardHeader}>
            <div className={styles.infoCardIcon}>{card.icon}</div>
            {!card.active && (
              <span className={styles.comingSoonBadge}>
                {t('contact.status.comingSoon', 'Coming Soon')}
              </span>
            )}
          </div>
          <div className={styles.infoCardTitle}>{card.title}</div>
          <div className={styles.infoCardText}>{card.text}</div>
          {card.active ? (
            <a href={`mailto:${card.link}`} className={styles.infoCardLink}>
              {card.link}
            </a>
          ) : (
            <span className={styles.infoCardLinkDisabled}>{card.link}</span>
          )}
        </div>
      ))}
    </div>
  )
}
