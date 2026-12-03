import { useTranslation } from 'react-i18next'
import styles from './ContactFaq.module.css'

export default function ContactOffice() {
  const { t } = useTranslation('legal')

  return (
    <section className={styles.officeSection}>
      <h3 className={styles.officeTitle}>
        {t('contact.office.title', 'Our Office')}
      </h3>
      <div className={styles.officeInfo}>
        <p><strong>BeSync B.V.</strong></p>
        <p>Amsterdam, Netherlands 🇳🇱</p>
        <p className={styles.officeNote}>
          {t('contact.office.note', 'We\'re a remote-first team with our headquarters in Amsterdam.')}
        </p>
      </div>
    </section>
  )
}
