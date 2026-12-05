/**
 * Contact Page Tests
 *
 * Covers the page shell and its extracted pieces (form, info cards, FAQ,
 * social links, office) plus the submit flow held by useContactForm.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}))

const submitContactForm = vi.fn()
vi.mock('../lib/contact-form', () => ({
  submitContactForm: (...args: unknown[]) => submitContactForm(...args),
}))

import Contact from './Contact'

function fillForm() {
  fireEvent.change(screen.getByLabelText('Your Name'), { target: { value: 'Ada' } })
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'ada@example.com' } })
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'privacy' } })
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } })
}

/** Clicks inside an async act, so the submit's promise settles and the toast renders before the assertions. */
function clickAndFlush(element: HTMLElement) {
  return act(() => {
    fireEvent.click(element)
    return Promise.resolve()
  })
}

describe('Contact page', () => {
  beforeEach(() => {
    submitContactForm.mockReset()
  })

  it('renders hero, form, info cards, FAQ, social links and office', () => {
    const { container } = render(<Contact />)

    expect(screen.getByRole('heading', { level: 1, name: 'Get in Touch' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send Message' })).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'admin@besync.app' })).toHaveAttribute('href', 'mailto:admin@besync.app')
    expect(screen.getAllByText('Coming Soon')).toHaveLength(2)
    expect(screen.getByText('Are you hiring?')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Instagram/ })).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('heading', { level: 3, name: 'Registered business' })).toBeInTheDocument()

    const main = container.querySelector('main')
    expect(main?.children).toHaveLength(4)
    expect(main?.parentElement).toBe(container.firstElementChild)
  })

  it('submits the form data, shows a success toast and resets the fields', async () => {
    submitContactForm.mockResolvedValue({ success: true })
    render(<Contact />)
    fillForm()

    await clickAndFlush(screen.getByRole('button', { name: 'Send Message' }))

    expect(submitContactForm).toHaveBeenCalledWith({
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'privacy',
      message: 'Hello',
    })
    expect(screen.getByText(/Message sent successfully!/)).toBeInTheDocument()
    expect(screen.getByLabelText('Your Name')).toHaveValue('')
    expect(screen.getByLabelText('Subject')).toHaveValue('general')
  })

  it('shows the error toast and keeps the fields when submission fails', async () => {
    submitContactForm.mockResolvedValue({ success: false, error: 'Network down' })
    render(<Contact />)
    fillForm()

    await clickAndFlush(screen.getByRole('button', { name: 'Send Message' }))

    expect(screen.getByText('Network down')).toBeInTheDocument()
    expect(screen.getByLabelText('Your Name')).toHaveValue('Ada')
    expect(screen.getByRole('button', { name: 'Send Message' })).not.toBeDisabled()
  })

  it('falls back to a generic message and closes the toast', async () => {
    submitContactForm.mockResolvedValue({ success: false })
    render(<Contact />)
    fillForm()

    await clickAndFlush(screen.getByRole('button', { name: 'Send Message' }))
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()

    const closeButtons = screen.getAllByRole('button').filter((b) => b.getAttribute('type') !== 'submit')
    await clickAndFlush(closeButtons[0])
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })
})
