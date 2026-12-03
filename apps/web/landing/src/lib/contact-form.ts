/**
 * Contact Form Service - BeSync Trust-Grade AI Platform
 * 
 * Handles contact form submissions and stores them in Firestore.
 */

import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase-config'
import { triggerContactNotification } from './contact-email-trigger'

export interface ContactFormData {
  name: string
  email: string
  subject: 'general' | 'privacy' | 'business' | 'safety' | 'other'
  message: string
}

export interface ContactFormResult {
  success: boolean
  error?: string
}

/**
 * Submit a contact form message
 * 
 * @param data - Form data (name, email, subject, message)
 * @returns Promise with success status and optional error message
 */
export async function submitContactForm(data: ContactFormData): Promise<ContactFormResult> {
  try {
    // Basic validation
    if (!data.name.trim() || data.name.length < 2) {
      return { success: false, error: 'Please enter your name' }
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(data.email)) {
      return { success: false, error: 'Please enter a valid email address' }
    }
    
    if (!data.message.trim() || data.message.length < 10) {
      return { success: false, error: 'Please enter a message (at least 10 characters)' }
    }

    // Add to Firestore
    await addDoc(collection(db, 'contact_messages'), {
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      subject: data.subject,
      message: data.message.trim(),
      timestamp: serverTimestamp(),
      userAgent: navigator.userAgent,
      status: 'new'
    })

    // Trigger admin notification email (non-blocking)
    void triggerContactNotification(data)
    
    console.log('[BeSync] Contact form submitted:', data.email)
    return { success: true }
  } catch (error) {
    console.error('[BeSync] Contact form error:', error)
    
    return { 
      success: false, 
      error: 'Could not send message. Please try again later.' 
    }
  }
}

export default submitContactForm
