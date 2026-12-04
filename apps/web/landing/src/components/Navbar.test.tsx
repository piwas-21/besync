/**
 * Navbar Tests
 *
 * Covers the Navbar shell and its extracted pieces (desktop and mobile
 * controls, drawer) plus the menu behaviour held by useNavbarMenu.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'

const changeLanguage = vi.fn()
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: { language: 'en', changeLanguage },
  }),
}))

import Navbar from './Navbar'
import { isCloseablePage } from './navbar/useNavbarMenu'

function LocationProbe() {
  return <span data-testid="location">{useLocation().pathname}</span>
}

function renderNavbar(path = '/', theme: 'dark' | 'light' = 'dark') {
  const onThemeToggle = vi.fn()
  const onMobileMenuChange = vi.fn()
  render(
    <MemoryRouter initialEntries={[path]}>
      <Navbar theme={theme} onThemeToggle={onThemeToggle} onMobileMenuChange={onMobileMenuChange} />
      <LocationProbe />
    </MemoryRouter>,
  )
  return { onThemeToggle, onMobileMenuChange }
}

const drawer = () => document.querySelector('[class*="mobileDrawer"]') as HTMLElement

describe('Navbar', () => {
  beforeEach(() => {
    changeLanguage.mockReset()
    sessionStorage.clear()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the logo and the five desktop links in journey order', () => {
    renderNavbar()
    expect(screen.getByAltText('BeSync Logo')).toHaveAttribute('src', '/logo-dark.png')
    const desktopLinks = document.querySelectorAll('nav ul a')
    expect([...desktopLinks].map((a) => a.getAttribute('href'))).toEqual([
      '/#manifesto', '/features', '/#pricing', '/blog', '/about',
    ])
  })

  it('shows the CTA and hamburger on the landing page, with the light logo in light mode', () => {
    renderNavbar('/', 'light')
    expect(screen.getByAltText('BeSync Logo')).toHaveAttribute('src', '/logo-light.png')
    expect(screen.getByText('nav.joinWaitlist')).toHaveAttribute('href', '/#cta')
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Close page' })).not.toBeInTheDocument()
  })

  it('toggles the theme from every theme button', () => {
    const { onThemeToggle } = renderNavbar()
    screen.getAllByRole('button', { name: 'theme.light', hidden: true }).forEach((b) => fireEvent.click(b))
    expect(onThemeToggle).toHaveBeenCalledTimes(3)
  })

  it('changes and remembers the language from a selector', () => {
    renderNavbar()
    fireEvent.change(screen.getAllByLabelText('language.select')[0], { target: { value: 'nl' } })
    expect(changeLanguage).toHaveBeenCalledWith('nl')
    expect(localStorage.getItem('besync-language')).toBe('nl')
  })

  it('opens the drawer, locks scrolling and reports the state', () => {
    const { onMobileMenuChange } = renderNavbar()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(drawer().className).toMatch(/drawerOpen/)
    expect(drawer()).toHaveAttribute('aria-hidden', 'false')
    expect(document.body.style.overflow).toBe('hidden')
    expect(onMobileMenuChange).toHaveBeenLastCalledWith(true)
    expect(screen.getAllByRole('button', { name: 'Close menu' })).toHaveLength(2)
  })

  it('closes the drawer with Escape, the close button, the backdrop and the contact link', () => {
    renderNavbar()
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))

    open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(drawer().className).not.toMatch(/drawerOpen/)
    expect(document.body.style.overflow).toBe('')

    open()
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(drawer().className).toMatch(/drawerOpen/)
    fireEvent.click(drawer().querySelector('[class*="drawerHeader"] button') as HTMLElement)
    expect(drawer().className).not.toMatch(/drawerOpen/)

    open()
    fireEvent.click(drawer().querySelector('[class*="drawerBackdrop"]') as HTMLElement)
    expect(drawer().className).not.toMatch(/drawerOpen/)

    open()
    fireEvent.click(screen.getByText('Contact'))
    expect(drawer().className).not.toMatch(/drawerOpen/)
  })

  it('scrolls to an in-page section after closing the drawer', () => {
    vi.useFakeTimers()
    const section = document.createElement('section')
    section.id = 'pricing'
    section.scrollIntoView = vi.fn()
    document.body.appendChild(section)

    renderNavbar()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    const item = [...drawer().querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/#pricing') as HTMLElement
    expect(item.style.transitionDelay).toBe('200ms')
    fireEvent.click(item)
    expect(drawer().className).not.toMatch(/drawerOpen/)
    act(() => { vi.advanceTimersByTime(150) })
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    section.remove()
  })

  it('lets page links navigate normally and only closes the drawer', () => {
    renderNavbar()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    const item = [...drawer().querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/blog') as HTMLElement
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => { item.dispatchEvent(event) })
    expect(event.defaultPrevented).toBe(false)
    expect(drawer().className).not.toMatch(/drawerOpen/)
  })

  it('shows close buttons instead of the CTA and drawer on dedicated pages', () => {
    renderNavbar('/about')
    expect(screen.getAllByRole('button', { name: 'Close page' })).toHaveLength(2)
    expect(screen.queryByText('nav.joinWaitlist')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument()
    expect(drawer()).toBeNull()
  })

  it('returns home and asks for scroll restoration when a dedicated page is closed', () => {
    renderNavbar('/privacy')
    fireEvent.click(screen.getAllByRole('button', { name: 'Close page' })[0])
    expect(screen.getByTestId('location').textContent).toBe('/')
    expect(sessionStorage.getItem('besync-restore-scroll')).toBe('true')
  })

  it('closes a dedicated page with Escape', () => {
    renderNavbar('/blog/some-post')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByTestId('location').textContent).toBe('/')
  })
})

describe('isCloseablePage', () => {
  it('matches dedicated pages and blog posts only', () => {
    expect(isCloseablePage('/terms')).toBe(true)
    expect(isCloseablePage('/blog/a-post')).toBe(true)
    expect(isCloseablePage('/')).toBe(false)
    expect(isCloseablePage('/unknown')).toBe(false)
  })
})
