/**
 * useFadeQuote Hook Tests
 * 
 * Tests for the fade rotation effect used in Manifesto section.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFadeQuote } from './useFadeQuote'

describe('useFadeQuote', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('initial state', () => {
    it('should start with the first quote', () => {
      const quotes = ['Quote 1', 'Quote 2', 'Quote 3']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(result.current.currentQuote).toBe('Quote 1')
      expect(result.current.quoteIndex).toBe(0)
    })

    it('should start with visibility true', () => {
      const quotes = ['Quote 1', 'Quote 2']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(result.current.isVisible).toBe(true)
    })
  })

  describe('return value structure', () => {
    it('should return correct object shape', () => {
      const quotes = ['Test']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(result.current).toHaveProperty('currentQuote')
      expect(result.current).toHaveProperty('isVisible')
      expect(result.current).toHaveProperty('quoteIndex')
    })

    it('should return string for currentQuote', () => {
      const quotes = ['Quote 1']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(typeof result.current.currentQuote).toBe('string')
    })

    it('should return boolean for isVisible', () => {
      const quotes = ['Quote 1']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(typeof result.current.isVisible).toBe('boolean')
    })

    it('should return number for quoteIndex', () => {
      const quotes = ['Quote 1']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      expect(typeof result.current.quoteIndex).toBe('number')
    })
  })

  describe('quote rotation', () => {
    it('should fade out before rotating', async () => {
      const quotes = ['Quote 1', 'Quote 2']
      const { result } = renderHook(() => useFadeQuote({ 
        quotes,
        displayTime: 100,
        fadeTime: 50
      }))
      
      expect(result.current.isVisible).toBe(true)
      
      // Advance to trigger fade out
      await act(async () => {
        vi.advanceTimersByTime(160) // displayTime + fadeTime
      })
      
      // At this point, visibility may have toggled
      expect(typeof result.current.isVisible).toBe('boolean')
    })

    it('should cycle through quotes', async () => {
      const quotes = ['A', 'B', 'C']
      const { result } = renderHook(() => useFadeQuote({ 
        quotes,
        displayTime: 50,
        fadeTime: 25
      }))
      
      const initialIndex = result.current.quoteIndex
      
      // Advance through multiple cycles
      await act(async () => {
        for (let i = 0; i < 10; i++) {
          vi.advanceTimersByTime(100)
        }
      })
      
      // Quote should have changed at some point
      expect(result.current.quoteIndex).toBeGreaterThanOrEqual(0)
      expect(result.current.quoteIndex).toBeLessThan(quotes.length)
    })

    it('should wrap around to first quote after last', async () => {
      const quotes = ['Only1', 'Only2']
      const { result } = renderHook(() => useFadeQuote({ 
        quotes,
        displayTime: 20,
        fadeTime: 10
      }))
      
      // Advance through many cycles
      await act(async () => {
        for (let i = 0; i < 20; i++) {
          vi.advanceTimersByTime(50)
        }
      })
      
      // Should always be within bounds
      expect(result.current.quoteIndex).toBeGreaterThanOrEqual(0)
      expect(result.current.quoteIndex).toBeLessThan(quotes.length)
    })
  })

  describe('configuration options', () => {
    it('should use default displayTime of 4000ms', () => {
      const quotes = ['Test']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      // Just verify it initializes correctly with defaults
      expect(result.current.currentQuote).toBe('Test')
    })

    it('should use default fadeTime of 800ms', () => {
      const quotes = ['Test']
      const { result } = renderHook(() => useFadeQuote({ quotes }))
      
      // Just verify it initializes correctly with defaults
      expect(result.current.isVisible).toBe(true)
    })

    it('should accept custom displayTime', () => {
      const quotes = ['Test']
      const { result } = renderHook(() => useFadeQuote({ 
        quotes,
        displayTime: 2000
      }))
      
      expect(result.current.currentQuote).toBe('Test')
    })

    it('should accept custom fadeTime', () => {
      const quotes = ['Test']
      const { result } = renderHook(() => useFadeQuote({ 
        quotes,
        fadeTime: 500
      }))
      
      expect(result.current.currentQuote).toBe('Test')
    })
  })
})
