/**
 * Experience section Tests
 *
 * The phone mockup is a picture of the app: its swipe buttons are not controls of this page.
 */

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}))

import Experience from './Experience'

describe('Experience phone mockup', () => {
  it('shows the swipe actions without exposing them as buttons or tab stops', () => {
    const { container } = render(<Experience />)

    for (const symbol of ['✕', '★', '♥']) {
      const action = screen.getByText(symbol, { ignore: false })
      expect(action.tagName).toBe('SPAN')
      expect(action.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(screen.queryByRole('button', { name: /[✕★♥]/ })).toBeNull()
    expect(container.querySelectorAll('button')).toHaveLength(0)
  })
})
