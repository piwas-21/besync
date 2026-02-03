/**
 * webVitals Service Tests
 * 
 * Tests for Core Web Vitals initialization.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock web-vitals module
vi.mock('web-vitals', () => ({
  onCLS: vi.fn(),
  onFCP: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onTTFB: vi.fn()
}))

import { initWebVitals } from './webVitals'
import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals'

describe('webVitals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('initWebVitals', () => {
    it('should be a function', () => {
      expect(typeof initWebVitals).toBe('function')
    })

    it('should call all web-vitals callbacks', () => {
      initWebVitals()
      
      expect(onCLS).toHaveBeenCalledTimes(1)
      expect(onFCP).toHaveBeenCalledTimes(1)
      expect(onINP).toHaveBeenCalledTimes(1)
      expect(onLCP).toHaveBeenCalledTimes(1)
      expect(onTTFB).toHaveBeenCalledTimes(1)
    })

    it('should pass callback functions to web-vitals', () => {
      initWebVitals()
      
      // Each should be called with a function
      expect(onCLS).toHaveBeenCalledWith(expect.any(Function))
      expect(onFCP).toHaveBeenCalledWith(expect.any(Function))
      expect(onINP).toHaveBeenCalledWith(expect.any(Function))
      expect(onLCP).toHaveBeenCalledWith(expect.any(Function))
      expect(onTTFB).toHaveBeenCalledWith(expect.any(Function))
    })

    it('should not throw when called multiple times', () => {
      expect(() => {
        initWebVitals()
        initWebVitals()
      }).not.toThrow()
    })
  })
})
