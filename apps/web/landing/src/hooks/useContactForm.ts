import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { submitContactForm, type ContactFormData } from '../lib/contact-form'

export type ContactToastState = {
  message: string
  type: 'success' | 'error'
  isVisible: boolean
}

/**
 * Contact page form + toast state: holds the field values, the submitting
 * flag and the toast shown after submitContactForm resolves.
 */
export function useContactForm() {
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
  const [toast, setToast] = useState<ContactToastState>({ message: '', type: 'success', isVisible: false })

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

  const closeToast = () => setToast(prev => ({ ...prev, isVisible: false }))

  return { formData, setFormData, isSubmitting, handleSubmit, toast, closeToast }
}
