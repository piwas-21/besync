import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { addDoc } from 'firebase/firestore'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import common from '../public/locales/en/common.json'
import landing from '../public/locales/en/landing.json'
import legal from '../public/locales/en/legal.json'
import App from './App'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, name) => name),
  addDoc: vi.fn(async () => ({ id: 'test-document' })),
  serverTimestamp: vi.fn(),
  getCountFromServer: vi.fn(async () => ({ data: () => ({ count: 25 }) })),
}))
vi.mock('./lib/firebase-config', () => ({ db: {} }))

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    resources: { en: { common, landing, legal } },
    defaultNS: 'common',
    interpolation: { escapeValue: false },
  })
})

afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function renderRoute(path = '/') {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('landing site', () => {
  it.each(['/terms', '/privacy', '/cookies', '/contact'])('discloses the Piwas operator at %s', (path) => {
    renderRoute(path)
    expect(screen.getByText('Piwas', { exact: true })).toBeVisible()
    expect(screen.getByText(/KvK 95898115/)).toBeVisible()
    expect(screen.getByText(/2132 HV Hoofddorp/)).toBeVisible()
  })

  it('describes the supported Premium passes without static prices', () => {
    renderRoute('/terms')
    expect(screen.getByText(/one-time pass for 30 or 90 days/)).toBeVisible()
    expect(screen.queryByText(/€49\.99/)).not.toBeInTheDocument()
  })

  it('renders the home page and lets visitors switch between FAQ answers', async () => {
    const user = userEvent.setup()
    renderRoute()

    const launch = screen.getByRole('button', { name: landing.faq.items.launch.question })
    const platforms = screen.getByRole('button', { name: landing.faq.items.platforms.question })
    expect(launch).toHaveAttribute('aria-expanded', 'false')
    await user.click(launch)
    expect(launch).toHaveAttribute('aria-expanded', 'true')
    await user.click(platforms)
    expect(platforms).toHaveAttribute('aria-expanded', 'true')
    expect(launch).toHaveAttribute('aria-expanded', 'false')
    await user.click(platforms)
    expect(platforms).toHaveAttribute('aria-expanded', 'false')
  })

  it('applies the saved theme when a visitor opens a secondary page directly', () => {
    localStorage.setItem('besync-theme', 'light')
    renderRoute('/about')

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
  })

  it('lets visitors switch the theme and saves their choice', async () => {
    const user = userEvent.setup()
    renderRoute()

    await user.click(screen.getAllByRole('button', { name: 'Light' })[0])
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem('besync-theme')).toBe('light')
    await user.click(screen.getAllByRole('button', { name: 'Dark' })[0])
    expect(localStorage.getItem('besync-theme')).toBe('dark')
  })

  it('validates a contact request and submits a valid one', async () => {
    const user = userEvent.setup()
    renderRoute('/contact')

    await user.type(screen.getByLabelText('Your Name'), 'A')
    await user.type(screen.getByLabelText('Email Address'), 'test@example.com')
    await user.selectOptions(screen.getByLabelText('Subject'), 'privacy')
    await user.type(screen.getByLabelText('Message'), 'Please send details about my account.')
    await user.click(screen.getByRole('button', { name: 'Send Message' }))

    expect(await screen.findByText('Please enter your name')).toBeInTheDocument()
    expect(addDoc).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Your Name'), 'lex')
    await user.click(screen.getByRole('button', { name: 'Send Message' }))

    expect(await screen.findByText(/Message sent successfully/)).toBeInTheDocument()
    expect(addDoc).toHaveBeenCalledWith('contact_messages', expect.objectContaining({
      name: 'Alex',
      email: 'test@example.com',
      subject: 'privacy',
      message: 'Please send details about my account.',
    }))
    expect(screen.getByLabelText('Your Name')).toHaveValue('')
  })

  it.each(['/contact', '/careers', '/features', '/blog'])('renders the main heading for %s', (route) => {
    renderRoute(route)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})
