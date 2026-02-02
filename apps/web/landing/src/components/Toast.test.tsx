/**
 * Toast Component Tests
 * 
 * Tests for the Toast notification component.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Toast from './Toast'

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('rendering', () => {
    it('should render toast message when visible', () => {
      render(<Toast message="Test message" type="success" isVisible={true} onClose={() => {}} />)
      
      expect(screen.getByText('Test message')).toBeInTheDocument()
    })

    it('should not render when not visible', () => {
      render(<Toast message="Test" type="success" isVisible={false} onClose={() => {}} />)
      
      expect(screen.queryByText('Test')).not.toBeInTheDocument()
    })

    it('should have close button when visible', () => {
      render(<Toast message="Test" type="success" isVisible={true} onClose={() => {}} />)
      
      const closeButton = screen.getByRole('button')
      expect(closeButton).toBeInTheDocument()
    })
  })

  describe('types', () => {
    it('should render success type with emoji', () => {
      render(<Toast message="Success!" type="success" isVisible={true} onClose={() => {}} />)
      
      expect(screen.getByText('🎉')).toBeInTheDocument()
    })

    it('should render error type with emoji', () => {
      render(<Toast message="Error!" type="error" isVisible={true} onClose={() => {}} />)
      
      expect(screen.getByText('⚠️')).toBeInTheDocument()
    })
  })

  describe('interactions', () => {
    it('should call onClose when close button is clicked', () => {
      const handleClose = vi.fn()
      render(<Toast message="Test" type="success" isVisible={true} onClose={handleClose} />)
      
      const closeButton = screen.getByRole('button')
      fireEvent.click(closeButton)
      
      expect(handleClose).toHaveBeenCalledTimes(1)
    })

    it('should auto-dismiss after 4 seconds', async () => {
      const handleClose = vi.fn()
      render(<Toast message="Test" type="success" isVisible={true} onClose={handleClose} />)
      
      vi.advanceTimersByTime(4000)
      
      expect(handleClose).toHaveBeenCalledTimes(1)
    })
  })
})
