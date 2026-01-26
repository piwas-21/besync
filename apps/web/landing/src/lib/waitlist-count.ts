/**
 * Waitlist Count Service - BeSync
 * 
 * Fetches the actual count of waitlist signups from Firestore.
 * Used to display real-time social proof counter.
 */

import { collection, getCountFromServer } from 'firebase/firestore'
import { db } from './firebase-config'

// Baseline number (existing signups before tracking)
const BASELINE_COUNT = 1451

// Cache to avoid excessive Firestore reads
let cachedCount: number | null = null
let cacheTimestamp: number = 0
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

/**
 * Get the total waitlist count (baseline + actual signups)
 * 
 * @returns Promise with total count
 */
export async function getWaitlistCount(): Promise<number> {
  // Return cached value if still valid
  const now = Date.now()
  if (cachedCount !== null && (now - cacheTimestamp) < CACHE_TTL) {
    return cachedCount
  }

  try {
    // Get count from Firestore (efficient aggregation query)
    const waitlistRef = collection(db, 'waitlist')
    const snapshot = await getCountFromServer(waitlistRef)
    const actualSignups = snapshot.data().count

    // Calculate total (baseline + actual)
    const totalCount = BASELINE_COUNT + actualSignups
    
    // Update cache
    cachedCount = totalCount
    cacheTimestamp = now

    console.log('[BeSync] Waitlist count:', totalCount, '(baseline:', BASELINE_COUNT, '+ signups:', actualSignups, ')')
    return totalCount
  } catch (error) {
    console.error('[BeSync] Error fetching waitlist count:', error)
    
    // Return cached value if available, otherwise baseline
    return cachedCount ?? BASELINE_COUNT
  }
}

/**
 * Increment cached count locally (after successful signup)
 * Avoids refetching from Firestore immediately after user action
 */
export function incrementLocalCount(): void {
  if (cachedCount !== null) {
    cachedCount += 1
  }
}

export default getWaitlistCount
