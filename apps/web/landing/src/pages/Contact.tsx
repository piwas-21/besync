import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { submitContactForm, type ContactFormData } from '../lib/contact-form'
import Toast from '../components/Toast'
import styles from './Contact.module.css'

export default function Contact() {
  const { t } = useTranslation('legal')

  // Form state
  const [formData, setFormData] = useState<ContactFormData>({
    name: '',
    email: '',
    subject: 'general',
    message: ''
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // Toast state
  const [toast, setToast] = useState<{
    message: string
    type: 'success' | 'error'
    isVisible: boolean
  }>({ message: '', type: 'success', isVisible: false })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    
    setIsSubmitting(true)
    
    const result = await submitContactForm(formData)
    
    if (result.success) {
      setToast({
        message: '✅ ' + t('contact.form.success', 'Message sent successfully!'),
        type: 'success',
        isVisible: true
      })
      setFormData({
        name: '',
        email: '',
        subject: 'general',
        message: ''
      })
    } else {
      setToast({
        message: result.error || 'Something went wrong',
        type: 'error',
        isVisible: true
      })
    }
    
    setIsSubmitting(false)
  }

  const subjectOptions = [
    { value: 'general', label: t('contact.form.subjects.general', 'General Inquiry') },
    { value: 'privacy', label: t('contact.form.subjects.privacy', 'Privacy Request') },
    { value: 'business', label: t('contact.form.subjects.business', 'Business / Partnerships') },
    { value: 'safety', label: t('contact.form.subjects.safety', 'Safety Concern') },
    { value: 'other', label: t('contact.form.subjects.other', 'Other') },
  ]

  const infoCards = [
    {
      icon: '📧',
      title: t('contact.cards.general.title', 'General Inquiries'),
      text: t('contact.cards.general.description', 'Questions about BeSync? We\'re here to help.'),
      link: 'admin@besync.app',
      active: true,
    },
    {
      icon: '💼',
      title: t('contact.cards.business.title', 'Business & Press'),
      text: t('contact.cards.business.description', 'Partnership and media inquiries.'),
      link: 'press@besync.app',
      active: false,
    },
    {
      icon: '🛡️',
      title: t('contact.cards.privacy.title', 'Privacy & Data'),
      text: t('contact.cards.privacy.description', 'GDPR requests and data concerns.'),
      link: 'privacy@besync.app',
      active: false,
    },
  ]

  const socialLinks = [
    { icon: '📸', name: 'Instagram', handle: '@BeSyncdating', url: 'https://instagram.com/BeSyncdating' },
    { icon: '𝕏', name: 'X (Twitter)', handle: '@BeSyncdating', url: 'https://twitter.com/BeSyncdating' },
    { icon: '💼', name: 'LinkedIn', handle: 'BeSync', url: 'https://linkedin.com/company/BeSyncdating' },
  ]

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
          <div className={styles.formCard}>
            <h2 className={styles.formTitle}>
              {t('contact.form.title', 'Send us a Message')}
            </h2>
            <p className={styles.formSubtitle}>
              {t('contact.form.subtitle', 'Fill out the form below and we\'ll get back to you soon.')}
              <span className={styles.responseHint}>
                💬 {t('contact.responseTime', 'We typically respond within 24-48 hours')}
              </span>
            </p>
            
            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.formRow}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="name">
                    {t('contact.form.name', 'Your Name')}
                  </label>
                  <input
                    type="text"
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder={t('contact.form.namePlaceholder', 'John Doe')}
                    required
                    disabled={isSubmitting}
                    className={styles.formInput}
                  />
                </div>
                
                <div className={styles.formGroup}>
                  <label className={styles.formLabel} htmlFor="email">
                    {t('contact.form.email', 'Email Address')}
                  </label>
                  <input
                    type="email"
                    id="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder={t('contact.form.emailPlaceholder', 'you@example.com')}
                    required
                    disabled={isSubmitting}
                    className={styles.formInput}
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel} htmlFor="subject">
                  {t('contact.form.subject', 'Subject')}
                </label>
                <select
                  id="subject"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value as ContactFormData['subject'] })}
                  disabled={isSubmitting}
                  className={styles.formSelect}
                >
                  {subjectOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel} htmlFor="message">
                  {t('contact.form.message', 'Message')}
                </label>
                <textarea
                  id="message"
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder={t('contact.form.messagePlaceholder', 'Tell us how we can help...')}
                  required
                  disabled={isSubmitting}
                  rows={5}
                  className={styles.formTextarea}
                />
              </div>

              <button 
                type="submit" 
                className={styles.formButton}
                disabled={isSubmitting}
              >
                {isSubmitting 
                  ? t('contact.form.sending', 'Sending...') 
                  : t('contact.form.send', 'Send Message')
                }
              </button>
            </form>
          </div>

          {/* Info Sidebar */}
          <div className={styles.infoSidebar}>
            {/* Info Cards */}
            {infoCards.map((card, index) => (
              <div key={index} className={`${styles.infoCard} ${!card.active ? styles.infoCardInactive : ''}`}>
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
        </div>

        {/* FAQ Section */}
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

        {/* Social Links */}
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

        {/* Office Info */}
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
      </main>

      {/* Toast Notification */}
      <Toast 
        message={toast.message}
        type={toast.type}
        isVisible={toast.isVisible}
        onClose={() => setToast(prev => ({ ...prev, isVisible: false }))}
      />
    </div>
  )
}
