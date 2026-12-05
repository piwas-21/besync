import { useTranslation } from 'react-i18next'
import Toast from '../components/Toast'
import ContactForm from '../components/contact/ContactForm'
import ContactInfoCards from '../components/contact/ContactInfoCards'
import ContactFaq from '../components/contact/ContactFaq'
import ContactSocial from '../components/contact/ContactSocial'
import ContactOffice from '../components/contact/ContactOffice'
import { useContactForm } from '../hooks/useContactForm'
import styles from './Contact.module.css'

export default function Contact() {
  const { t } = useTranslation('legal')
  const { formData, setFormData, isSubmitting, handleSubmit, toast, closeToast } = useContactForm()

  return (
    <div className={styles.page}>
      {/* Hero Header */}
      <header className={styles.hero}>
        <h1 className={styles.heroTitle}>{t('contact.title', 'Get in Touch')}</h1>
        <p className={styles.heroSubtitle}>
          {t('contact.subtitle', 'Have a question or feedback? We\'d love to hear from you.')}
        </p>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        {/* Split Layout: Form + Info Cards */}
        <div className={styles.splitLayout}>
          {/* Form Card */}
          <ContactForm
            formData={formData}
            setFormData={setFormData}
            isSubmitting={isSubmitting}
            onSubmit={handleSubmit}
          />

          {/* Info Sidebar */}
          <ContactInfoCards />
        </div>

        {/* FAQ Section */}
        <ContactFaq />

        {/* Social Links */}
        <ContactSocial />

        {/* Office Info */}
        <ContactOffice />
      </main>

      {/* Toast Notification */}
      <Toast
        message={toast.message}
        type={toast.type}
        isVisible={toast.isVisible}
        onClose={closeToast}
      />
    </div>
  )
}
