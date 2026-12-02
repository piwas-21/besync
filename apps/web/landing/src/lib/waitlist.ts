/**
 * Waitlist Service - BeSync Trust-Grade AI Platform
 * 
 * Handles email collection for the early access waitlist.
 * Stores submissions in Firestore with source tracking.
 */

import { collection, addDoc, serverTimestamp, getCountFromServer, query, where, getDocs } from 'firebase/firestore'
import { db } from './firebase-config'
import { triggerWaitlistEmail } from './waitlist-email-trigger'
import { triggerAlreadyRegisteredEmail } from './already-registered-trigger'
import type { SupportedLocale } from './email-templates'

export interface WaitlistEntry {
  email: string
  source: 'hero' | 'cta' | 'footer'
  timestamp: ReturnType<typeof serverTimestamp>
  userAgent: string
}

export interface WaitlistResult {
  success: boolean
  error?: string
  isExisting?: boolean // True if email was already registered
}

// Cache for waitlist count (avoid excessive reads)
let cachedCount: number | null = null
let cacheTimestamp: number = 0
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

/**
 * Get the current waitlist count
 * 
 * @returns Promise with the count of waitlist entries
 */
export async function getWaitlistCount(): Promise<number> {
  const now = Date.now()
  
  // Return cached count if still valid
  if (cachedCount !== null && (now - cacheTimestamp) < CACHE_DURATION) {
    return cachedCount
  }
  
  try {
    const waitlistRef = collection(db, 'waitlist')
    const snapshot = await getCountFromServer(waitlistRef)
    cachedCount = snapshot.data().count
    cacheTimestamp = now
    return cachedCount
  } catch (error) {
    console.error('[BeSync] Count error:', error)
    // Return cached value if available, otherwise 0
    return cachedCount ?? 0
  }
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
  source: WaitlistEntry['source'],
  locale: SupportedLocale = 'en'
): Promise<WaitlistResult> {
  try {
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return { success: false, error: 'Invalid email address' }
    }

    const normalizedEmail = email.toLowerCase().trim()
    
    // Check if email already exists (deduplication)
    const waitlistRef = collection(db, 'waitlist')
    const existingQuery = query(waitlistRef, where('email', '==', normalizedEmail))
    const existingDocs = await getDocs(existingQuery)
    
    if (!existingDocs.empty) {
      // Email already registered - send reminder email instead
      console.log('[BeSync] Email already on waitlist:', normalizedEmail)
      void triggerAlreadyRegisteredEmail(normalizedEmail, locale)
      return { success: true, isExisting: true }
    }

    // Add to Firestore (new signup)
    await addDoc(waitlistRef, {
      email: normalizedEmail,
      source,
      timestamp: serverTimestamp(),
      userAgent: navigator.userAgent
    })

    // Invalidate cache on successful add
    cachedCount = cachedCount !== null ? cachedCount + 1 : null
    
    // Trigger confirmation email (non-blocking)
    void triggerWaitlistEmail(normalizedEmail, locale)
    
    console.log('[BeSync] Waitlist signup:', normalizedEmail, 'from', source)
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
