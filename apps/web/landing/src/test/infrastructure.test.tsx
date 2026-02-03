/**
 * Infrastructure Verification Test
 * 
 * This test file verifies that the testing infrastructure is working correctly:
 * - Vitest runs
 * - React Testing Library works
 * - jest-dom matchers are available
 * - Browser API mocks are set up
 */

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useState } from 'react'

// Simple test component
function Counter() {
  const [count, setCount] = useState(0)
  return (
    <div>
      <p data-testid="count">Count: {count}</p>
      <button onClick={() => setCount(c => c + 1)}>Increment</button>
    </div>
  )
}

describe('Test Infrastructure', () => {
  it('should run basic assertions', () => {
    expect(1 + 1).toBe(2)
    expect('hello').toContain('ell')
    expect([1, 2, 3]).toHaveLength(3)
  })

  it('should have jest-dom matchers available', () => {
    render(<Counter />)
    
    const countElement = screen.getByTestId('count')
    expect(countElement).toBeInTheDocument()
    expect(countElement).toHaveTextContent('Count: 0')
  })

  it('should render React components correctly', () => {
    render(<Counter />)
    
    const button = screen.getByRole('button', { name: /increment/i })
    expect(button).toBeInTheDocument()
  })

  it('should have matchMedia mock available', () => {
    expect(window.matchMedia).toBeDefined()
    expect(typeof window.matchMedia).toBe('function')
  })

  it('should have IntersectionObserver mock available', () => {
    expect(window.IntersectionObserver).toBeDefined()
  })

  it('should have ResizeObserver mock available', () => {
    expect(window.ResizeObserver).toBeDefined()
  })

  it('should allow vi.fn() for mocking', () => {
    const mockFn = vi.fn()
    mockFn('test')
    expect(mockFn).toHaveBeenCalledWith('test')
    expect(mockFn).toHaveBeenCalledTimes(1)
  })
})
