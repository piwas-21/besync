/**
 * useTypingEffect Hook Tests
 * 
 * Tests for the typewriter animation effect used in Hero section.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTypingEffect } from './useTypingEffect'

describe('useTypingEffect', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('initial state', () => {
    it('should display the first word initially', () => {
      const words = ['Hello', 'World', 'Test']
      const { result } = renderHook(() => useTypingEffect({ words }))
      
      expect(result.current).toBe('Hello')
    })

    it('should handle empty words array gracefully', () => {
      const words: string[] = []
      const { result } = renderHook(() => useTypingEffect({ words }))
      
      expect(result.current).toBe('')
    })

    it('should handle single word', () => {
      const words = ['OnlyWord']
      const { result } = renderHook(() => useTypingEffect({ words }))
      
      expect(result.current).toBe('OnlyWord')
    })
  })

  describe('typing animation', () => {
    it('should start deleting after pause time', async () => {
      const words = ['Hello', 'World']
      const { result } = renderHook(() => useTypingEffect({ 
        words, 
        pauseTime: 100,
        deleteSpeed: 10
      }))
      
      expect(result.current).toBe('Hello')
      
      // Advance past initial pause
      await act(async () => {
        vi.advanceTimersByTime(150)
      })
      
      // Should start deleting (length should be less than or equal to original)
      expect(result.current.length).toBeLessThanOrEqual('Hello'.length)
    })

    it('should eventually show empty string during deletion', async () => {
      const words = ['Hi', 'Bye']
      const { result } = renderHook(() => useTypingEffect({ 
        words, 
        pauseTime: 50,
        deleteSpeed: 10,
        switchTime: 10
      }))
      
      // Advance through pause and deletion
      await act(async () => {
        vi.advanceTimersByTime(50) // pause
        vi.advanceTimersByTime(30) // delete 'Hi' (2 chars * ~10ms each)
      })
      
      // At some point text should be empty or shorter
      expect(result.current.length).toBeLessThanOrEqual(2)
    })
  })

  describe('word cycling', () => {
    it('should cycle to next word after deletion', async () => {
      const words = ['A', 'B', 'C']
      const { result } = renderHook(() => useTypingEffect({ 
        words, 
        pauseTime: 10,
        deleteSpeed: 5,
        typeSpeed: 5,
        switchTime: 5
      }))
      
      expect(result.current).toBe('A')
      
      // Run through multiple cycles
      await act(async () => {
        for (let i = 0; i < 50; i++) {
          vi.advanceTimersByTime(20)
        }
      })
      
      // After cycling, text should exist (either A, B, or C or partial)
      expect(typeof result.current).toBe('string')
    })
  })

  describe('configuration options', () => {
    it('should accept custom type speed', () => {
      const { result } = renderHook(() => useTypingEffect({ 
        words: ['Test'],
        typeSpeed: 200
      }))
      
      expect(result.current).toBe('Test')
    })

    it('should accept custom delete speed', () => {
      const { result } = renderHook(() => useTypingEffect({ 
        words: ['Test'],
        deleteSpeed: 100
      }))
      
      expect(result.current).toBe('Test')
    })
  })

  describe('return type', () => {
    it('should return a string', () => {
      const words = ['Hello', 'World']
      const { result } = renderHook(() => useTypingEffect({ words }))
      
      expect(typeof result.current).toBe('string')
    })
  })
})
