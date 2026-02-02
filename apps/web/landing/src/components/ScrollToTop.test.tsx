/**
 * ScrollToTop Component Tests
 * 
 * Tests for the scroll-to-top button component.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ScrollToTop from './ScrollToTop'

describe('ScrollToTop', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset scroll position
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true })
  })

  describe('rendering', () => {
    it('should render a button element', () => {
      render(<ScrollToTop />)
      
      const button = screen.getByRole('button')
      expect(button).toBeInTheDocument()
    })

    it('should have accessible aria-label', () => {
      render(<ScrollToTop />)
      
      const button = screen.getByRole('button')
      expect(button).toHaveAttribute('aria-label', 'Scroll to top')
    })

    it('should have title attribute', () => {
      render(<ScrollToTop />)
      
      const button = screen.getByRole('button')
      expect(button).toHaveAttribute('title', 'Back to top')
    })
  })

  describe('interactions', () => {
    it('should call scrollTo when clicked', () => {
      render(<ScrollToTop />)
      
      const button = screen.getByRole('button')
      fireEvent.click(button)
      
      expect(window.scrollTo).toHaveBeenCalled()
    })

    it('should scroll to top with smooth behavior', () => {
      render(<ScrollToTop />)
      
      const button = screen.getByRole('button')
      fireEvent.click(button)
      
      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: 'smooth'
      })
    })
  })

  describe('hideWhenDrawerOpen prop', () => {
    it('should accept hideWhenDrawerOpen prop', () => {
      expect(() => {
        render(<ScrollToTop hideWhenDrawerOpen={true} />)
      }).not.toThrow()
    })

    it('should render without hideWhenDrawerOpen prop', () => {
      render(<ScrollToTop />)
      
      expect(screen.getByRole('button')).toBeInTheDocument()
    })
  })
})
