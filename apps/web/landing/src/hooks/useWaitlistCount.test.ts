/**
 * useWaitlistCount Hook Tests
 * 
 * Tests for the data fetching hook used to display waitlist count.
 */

import type { Dispatch, SetStateAction } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { useWaitlistCount } from './useWaitlistCount'

// Counts the state updates the hook asks for. React 18+ ignores an update after unmount without a
// warning, so this count is how the cleanup test sees whether the hook still tried one.
const stateUpdates = vi.hoisted(() => ({ count: 0 }))
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: <S,>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>] => {
      const [value, setValue] = actual.useState(initial)
      const countedSetValue: Dispatch<SetStateAction<S>> = (next) => {
        stateUpdates.count += 1
        setValue(next)
      }
      return [value, countedSetValue]
    },
  }
})

// Mock the waitlist-count module
vi.mock('../lib/waitlist-count', () => ({
  getWaitlistCount: vi.fn(),
  incrementLocalCount: vi.fn()
}))

import { getWaitlistCount, incrementLocalCount } from '../lib/waitlist-count'

const mockGetWaitlistCount = vi.mocked(getWaitlistCount)
const mockIncrementLocalCount = vi.mocked(incrementLocalCount)

describe('useWaitlistCount', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('initial state', () => {
    it('should start with loading true', () => {
      mockGetWaitlistCount.mockImplementation(() => new Promise(() => {})) // Never resolves
      
      const { result } = renderHook(() => useWaitlistCount())
      
      expect(result.current.isLoading).toBe(true)
    })

    it('should use default fallback of 1451', () => {
      mockGetWaitlistCount.mockImplementation(() => new Promise(() => {}))
      
      const { result } = renderHook(() => useWaitlistCount())
      
      expect(result.current.count).toBe(1451)
    })

    it('should use custom fallback when provided', () => {
      mockGetWaitlistCount.mockImplementation(() => new Promise(() => {}))
      
      const { result } = renderHook(() => useWaitlistCount(500))
      
      expect(result.current.count).toBe(500)
    })

    it('should have no error initially', () => {
      mockGetWaitlistCount.mockImplementation(() => new Promise(() => {}))
      
      const { result } = renderHook(() => useWaitlistCount())
      
      expect(result.current.error).toBeNull()
    })
  })

  describe('successful fetch', () => {
    it('should update count after successful fetch', async () => {
      mockGetWaitlistCount.mockResolvedValue(2500)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      expect(result.current.count).toBe(2500)
      expect(result.current.error).toBeNull()
    })

    it('should set loading to false after fetch', async () => {
      mockGetWaitlistCount.mockResolvedValue(1000)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
    })
  })

  describe('error handling', () => {
    it('should set error on fetch failure', async () => {
      const testError = new Error('Network error')
      mockGetWaitlistCount.mockRejectedValue(testError)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      expect(result.current.error).toBeInstanceOf(Error)
      expect(result.current.error?.message).toBe('Network error')
    })

    it('should handle non-Error rejection', async () => {
      mockGetWaitlistCount.mockRejectedValue('string error')
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      expect(result.current.error).toBeInstanceOf(Error)
      expect(result.current.error?.message).toBe('Failed to fetch count')
    })

    it('should keep fallback count on error', async () => {
      mockGetWaitlistCount.mockRejectedValue(new Error('Failed'))
      
      const { result } = renderHook(() => useWaitlistCount(999))
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      expect(result.current.count).toBe(999)
    })
  })

  describe('increment function', () => {
    it('should provide an increment function', async () => {
      mockGetWaitlistCount.mockResolvedValue(100)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      expect(typeof result.current.increment).toBe('function')
    })

    it('should increment count by 1 when called', async () => {
      mockGetWaitlistCount.mockResolvedValue(100)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.count).toBe(100)
      })
      
      act(() => {
        result.current.increment()
      })
      
      expect(result.current.count).toBe(101)
    })

    it('should call incrementLocalCount from lib', async () => {
      mockGetWaitlistCount.mockResolvedValue(100)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })
      
      act(() => {
        result.current.increment()
      })
      
      expect(mockIncrementLocalCount).toHaveBeenCalledTimes(1)
    })

    it('should allow multiple increments', async () => {
      mockGetWaitlistCount.mockResolvedValue(50)
      
      const { result } = renderHook(() => useWaitlistCount())
      
      await waitFor(() => {
        expect(result.current.count).toBe(50)
      })
      
      act(() => {
        result.current.increment()
        result.current.increment()
        result.current.increment()
      })
      
      expect(result.current.count).toBe(53)
    })
  })

  describe('return value structure', () => {
    it('should return correct object shape', () => {
      mockGetWaitlistCount.mockImplementation(() => new Promise(() => {}))
      
      const { result } = renderHook(() => useWaitlistCount())
      
      expect(result.current).toHaveProperty('count')
      expect(result.current).toHaveProperty('isLoading')
      expect(result.current).toHaveProperty('error')
      expect(result.current).toHaveProperty('increment')
    })
  })

  describe('cleanup', () => {
    it('should not update state after unmount', async () => {
      let resolvePromise: (value: number) => void
      mockGetWaitlistCount.mockImplementation(() => 
        new Promise(resolve => { resolvePromise = resolve })
      )
      
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { result, unmount } = renderHook(() => useWaitlistCount())

      // Unmount before promise resolves
      unmount()
      const updatesBeforeResolve = stateUpdates.count

      // Resolve the promise after unmount
      await act(async () => {
        resolvePromise!(999)
      })

      // The late result is ignored: no state update is even attempted, and the last rendered state
      // is still the loading fallback
      expect(stateUpdates.count).toBe(updatesBeforeResolve)
      expect(mockGetWaitlistCount).toHaveBeenCalledTimes(1)
      expect(result.current.count).toBe(1451)
      expect(result.current.isLoading).toBe(true)
      expect(result.current.error).toBeNull()
      expect(consoleErrorSpy).not.toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })
})
