/**
 * SectionBadge Component Tests
 * 
 * Tests for the SectionBadge UI component.
 */

import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import SectionBadge from './SectionBadge'

describe('SectionBadge', () => {
  describe('rendering', () => {
    it('should render number prop', () => {
      render(<SectionBadge number="01" />)
      
      expect(screen.getByText('01')).toBeInTheDocument()
    })

    it('should render as a span element', () => {
      render(<SectionBadge number="02" />)
      
      const badge = screen.getByText('02')
      expect(badge.tagName).toBe('SPAN')
    })
  })

  describe('styling', () => {
    it('should have className from module CSS', () => {
      const { container } = render(<SectionBadge number="03" />)
      
      expect(container.firstChild).toHaveClass(/badge/i)
    })
  })

  describe('props', () => {
    it('should render with different numbers', () => {
      const { rerender } = render(<SectionBadge number="01" />)
      expect(screen.getByText('01')).toBeInTheDocument()
      
      rerender(<SectionBadge number="02" />)
      expect(screen.getByText('02')).toBeInTheDocument()
    })

    it('should render text numbers', () => {
      render(<SectionBadge number="One" />)
      
      expect(screen.getByText('One')).toBeInTheDocument()
    })
  })
})
