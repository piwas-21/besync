import { useState, useEffect } from 'react'
import { getWaitlistCount, incrementLocalCount } from '../lib/waitlist-count'

interface UseWaitlistCountResult {
  count: number
  isLoading: boolean
  error: Error | null
  increment: () => void
}

/**
 * useWaitlistCount - Hook to fetch and manage waitlist count
 * 
 * Fetches the actual count from Firebase on mount and provides
 * methods to increment the local count after successful signups.
 * 
 * @param fallback - Fallback count to use while loading (default: 1451)
 * @returns Object with count, loading state, error, and increment function
 */
export function useWaitlistCount(fallback: number = 1451): UseWaitlistCountResult {
  const [count, setCount] = useState(fallback)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let mounted = true

    async function fetchCount() {
      try {
        const totalCount = await getWaitlistCount()
        if (mounted) {
          setCount(totalCount)
          setIsLoading(false)
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err : new Error('Failed to fetch count'))
          setIsLoading(false)
        }
      }
    }

    void fetchCount()

    return () => {
      mounted = false
    }
  }, [])

  const increment = () => {
    setCount(prev => prev + 1)
    incrementLocalCount()
  }

  return {
    count,
    isLoading,
    error,
    increment
  }
}

export default useWaitlistCount
