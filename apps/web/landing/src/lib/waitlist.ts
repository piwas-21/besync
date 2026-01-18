/**
 * Waitlist Service - BeSync Trust-Grade AI Platform
 * 
 * Handles email collection for the early access waitlist.
 * Stores submissions in Firestore with source tracking.
 */

import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase-config'

export interface WaitlistEntry {
  email: string
  source: 'hero' | 'cta' | 'footer'
  timestamp: ReturnType<typeof serverTimestamp>
  userAgent: string
}

export interface WaitlistResult {
  success: boolean
  error?: string
}

/**
 * Add an email to the waitlist
 * 
 * @param email - User's email address
 * @param source - Where the signup came from (hero, cta, footer)
 * @returns Promise with success status and optional error message
 */
export async function addToWaitlist(
  email: string, 
  source: WaitlistEntry['source']
): Promise<WaitlistResult> {
  try {
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return { success: false, error: 'Invalid email address' }
    }

    // Add to Firestore
    await addDoc(collection(db, 'waitlist'), {
      email: email.toLowerCase().trim(),
      source,
      timestamp: serverTimestamp(),
      userAgent: navigator.userAgent
    })

    console.log('[BeSync] Waitlist signup:', email, 'from', source)
    return { success: true }
  } catch (error) {
    console.error('[BeSync] Waitlist error:', error)
    
    // Return user-friendly error message
    return { 
      success: false, 
      error: 'Could not join waitlist. Please try again later.' 
    }
  }
}

export default addToWaitlist
