/**
 * waitlist-count Service Tests
 * 
 * Tests for the Firestore-based waitlist count service.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Firebase modules
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  getCountFromServer: vi.fn()
}))

vi.mock('./firebase-config', () => ({
  db: {}
}))

describe('waitlist-count module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
  })

  describe('module exports', () => {
    it('should export getWaitlistCount function', async () => {
      const module = await import('./waitlist-count')
      expect(typeof module.getWaitlistCount).toBe('function')
    })

    it('should export incrementLocalCount function', async () => {
      const module = await import('./waitlist-count')
      expect(typeof module.incrementLocalCount).toBe('function')
    })

    it('should have default export', async () => {
      const module = await import('./waitlist-count')
      expect(module.default).toBeDefined()
    })
  })

  describe('incrementLocalCount', () => {
    it('should not throw when called', async () => {
      const { incrementLocalCount } = await import('./waitlist-count')
      expect(() => incrementLocalCount()).not.toThrow()
    })
  })
})
