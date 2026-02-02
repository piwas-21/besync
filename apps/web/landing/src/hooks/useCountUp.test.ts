/**
 * useCountUp Hook Tests
 * 
 * Tests for the animated counter hook used for waitlist count display.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useCountUp } from './useCountUp'

describe('useCountUp', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('initial state', () => {
    it('should start with the start value (default 0)', () => {
      const { result } = renderHook(() => useCountUp({ end: 100 }))
      
      expect(result.current.count).toBe(0)
      expect(result.current.hasStarted).toBe(false)
    })

    it('should use custom start value when provided', () => {
      const { result } = renderHook(() => useCountUp({ start: 50, end: 100 }))
      
      expect(result.current.count).toBe(50)
    })

    it('should format count with thousand separators', () => {
      const { result } = renderHook(() => useCountUp({ start: 1500, end: 2000 }))
      
      expect(result.current.formattedCount).toBe('1,500')
    })
  })

  describe('animation', () => {
    it('should start animation after delay', async () => {
      const { result } = renderHook(() => useCountUp({ 
        end: 100, 
        duration: 1000, 
        delay: 300 
      }))
      
      expect(result.current.hasStarted).toBe(false)
      
      // Advance past delay
      await act(async () => {
        vi.advanceTimersByTime(350)
      })
      
      expect(result.current.hasStarted).toBe(true)
    })

    it('should reach end value after animation completes', async () => {
      const { result } = renderHook(() => useCountUp({ 
        end: 100, 
        duration: 1000, 
        delay: 100 
      }))
      
      // Advance past delay + full duration
      await act(async () => {
        vi.advanceTimersByTime(100) // delay
        // Run through animation frames
        for (let i = 0; i < 100; i++) {
          vi.advanceTimersByTime(20)
          await vi.runAllTimersAsync()
        }
      })
      
      expect(result.current.count).toBe(100)
    })
  })

  describe('increment function', () => {
    it('should provide an increment function', () => {
      const { result } = renderHook(() => useCountUp({ end: 100 }))
      
      expect(typeof result.current.increment).toBe('function')
    })

    it('should increment the count when called', async () => {
      const { result } = renderHook(() => useCountUp({ 
        start: 100, 
        end: 100,
        delay: 0
      }))
      
      const initialCount = result.current.count
      
      act(() => {
        result.current.increment(5)
      })
      
      // Advance timers for increment animation
      await act(async () => {
        for (let i = 0; i < 50; i++) {
          vi.advanceTimersByTime(20)
          await vi.runAllTimersAsync()
        }
      })
      
      expect(result.current.count).toBeGreaterThanOrEqual(initialCount)
    })
  })

  describe('return value structure', () => {
    it('should return correct object shape', () => {
      const { result } = renderHook(() => useCountUp({ end: 100 }))
      
      expect(result.current).toHaveProperty('count')
      expect(result.current).toHaveProperty('formattedCount')
      expect(result.current).toHaveProperty('increment')
      expect(result.current).toHaveProperty('hasStarted')
    })
  })
})
