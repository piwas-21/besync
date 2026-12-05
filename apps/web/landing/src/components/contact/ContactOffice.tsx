import { useTranslation } from 'react-i18next'
import MerchantDetails from '../MerchantDetails'
import styles from './ContactFaq.module.css'

export default function ContactOffice() {
  const { t } = useTranslation('legal')

  return (
    <section className={styles.officeSection}>
      <h3 className={styles.officeTitle}>
        {t('contact.office.title', 'Registered business')}
      </h3>
      <div className={styles.officeInfo}>
        <MerchantDetails />
      </div>
    </section>
  )
}
