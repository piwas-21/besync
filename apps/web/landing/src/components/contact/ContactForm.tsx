import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import type { ContactFormData } from '../../lib/contact-form'
import styles from './ContactForm.module.css'
import fields from './ContactFields.module.css'

type ContactFormProps = {
  formData: ContactFormData
  setFormData: Dispatch<SetStateAction<ContactFormData>>
  isSubmitting: boolean
  onSubmit: (e: FormEvent) => void
}

export default function ContactForm({ formData, setFormData, isSubmitting, onSubmit }: Readonly<ContactFormProps>) {
  const { t } = useTranslation('legal')

  const subjectOptions = [
    { value: 'general', label: t('contact.form.subjects.general', 'General Inquiry') },
    { value: 'privacy', label: t('contact.form.subjects.privacy', 'Privacy Request') },
    { value: 'business', label: t('contact.form.subjects.business', 'Business / Partnerships') },
    { value: 'safety', label: t('contact.form.subjects.safety', 'Safety Concern') },
    { value: 'other', label: t('contact.form.subjects.other', 'Other') },
  ]

  return (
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

      <form className={styles.form} onSubmit={onSubmit}>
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
              className={fields.formInput}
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
              className={fields.formInput}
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
            className={fields.formSelect}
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
            className={fields.formTextarea}
          />
        </div>

        <button
          type="submit"
          className={fields.formButton}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? t('contact.form.sending', 'Sending...')
            : t('contact.form.send', 'Send Message')
          }
        </button>
      </form>
    </div>
  )
}
