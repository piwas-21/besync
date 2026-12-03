import { useTranslation } from 'react-i18next'
import styles from './ContactFaq.module.css'

export default function ContactFaq() {
  const { t } = useTranslation('legal')

  const faqItems = [
    {
      question: t('contact.faq.response.question', 'How quickly do you respond?'),
      answer: t('contact.faq.response.answer', 'We aim to respond within 24-48 hours during business days.'),
    },
    {
      question: t('contact.faq.launch.question', 'When will BeSync launch?'),
      answer: t('contact.faq.launch.answer', 'We\'re targeting a 2026 launch. Join our waitlist for updates!'),
    },
    {
      question: t('contact.faq.privacy.question', 'How do I request my data?'),
      answer: t('contact.faq.privacy.answer', 'Contact privacy@besync.app with your request. We comply with GDPR.'),
    },
    {
      question: t('contact.faq.careers.question', 'Are you hiring?'),
      answer: t('contact.faq.careers.answer', 'We\'re always looking for talent! Send your CV to admin@besync.app.'),
    },
  ]

  return (
    <section className={styles.faqSection}>
      <h2 className={styles.faqTitle}>
        {t('contact.faq.title', 'Frequently Asked')}
      </h2>
      <p className={styles.faqSubtitle}>
        {t('contact.faq.subtitle', 'Quick answers to common questions')}
      </p>
      <div className={styles.faqGrid}>
        {faqItems.map((item, index) => (
          <div key={index} className={styles.faqItem}>
            <div className={styles.faqQuestion}>{item.question}</div>
            <div className={styles.faqAnswer}>{item.answer}</div>
          </div>
        ))}
      </div>
    </section>
  )
}
