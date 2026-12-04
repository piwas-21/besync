/**
 * Footer Tests
 *
 * Covers the Footer shell and its extracted pieces (brand column, link
 * columns, bottom bar) and the shared language selector.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const changeLanguage = vi.fn()
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: { language: 'tr', changeLanguage },
  }),
}))

import Footer from './Footer'

describe('Footer', () => {
  beforeEach(() => {
    changeLanguage.mockReset()
    sessionStorage.clear()
    localStorage.clear()
  })

  it('renders the brand, launch status and QR card', () => {
    render(<Footer />)
    expect(screen.getByText('BeSync')).toBeInTheDocument()
    expect(screen.getByText('Launching Soon')).toBeInTheDocument()
    expect(screen.getByText('Scan the QR code to get the BeSync app')).toBeInTheDocument()
  })

  it('links the four social profiles in a new tab with decorative icons', () => {
    render(<Footer />)
    for (const name of ['Instagram', 'X', 'TikTok', 'LinkedIn']) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('renders the three link columns and marks the waitlist as new', () => {
    render(<Footer />)
    for (const title of ['Product', 'Company', 'Legal']) {
      expect(screen.getByText(title)).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: /Waitlist/ })).toHaveAttribute('href', '/#cta')
    expect(screen.getByText('New')).toBeInTheDocument()
  })

  it('saves the scroll position before following a footer link', () => {
    window.scrollY = 420
    render(<Footer />)
    fireEvent.click(screen.getByRole('link', { name: 'Terms' }))
    expect(sessionStorage.getItem('besync-scroll-position')).toBe('420')
  })

  it('shows the copyright year and the current language', () => {
    render(<Footer />)
    expect(screen.getByText(`© ${new Date().getFullYear()} BeSync. All rights reserved.`)).toBeInTheDocument()
    expect(screen.getByText('TR')).toBeInTheDocument()
  })

  it('changes and remembers the language', () => {
    render(<Footer />)
    const select = screen.getByLabelText('Select language')
    expect(select).toHaveValue('tr')
    fireEvent.change(select, { target: { value: 'de' } })
    expect(changeLanguage).toHaveBeenCalledWith('de')
    expect(localStorage.getItem('besync-language')).toBe('de')
  })
})
