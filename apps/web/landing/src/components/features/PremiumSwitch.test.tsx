import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import PremiumSwitch from './PremiumSwitch'

describe('PremiumSwitch', () => {
  it('is a focusable switch named by its label, on by default', () => {
    render(<PremiumSwitch label="Flex Premium" />)
    const toggle = screen.getByRole('switch', { name: 'Flex Premium' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(toggle).toHaveAttribute('tabindex', '0')
    expect(screen.getByText('ACTIVE')).toBeInTheDocument()
  })

  it('toggles with a click', async () => {
    render(<PremiumSwitch label="Flex Premium" />)
    const toggle = screen.getByRole('switch', { name: 'Flex Premium' })
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('PAUSED')).toBeInTheDocument()
  })

  it('toggles from the keyboard with Space and Enter', async () => {
    const user = userEvent.setup()
    render(<PremiumSwitch label="Flex Premium" />)
    const toggle = screen.getByRole('switch', { name: 'Flex Premium' })
    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('ignores other keys', async () => {
    const user = userEvent.setup()
    render(<PremiumSwitch label="Flex Premium" />)
    const toggle = screen.getByRole('switch', { name: 'Flex Premium' })
    await user.tab()
    await user.keyboard('a')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('prevents the default action (page scroll) only for Space and Enter', () => {
    render(<PremiumSwitch label="Flex Premium" />)
    const toggle = screen.getByRole('switch', { name: 'Flex Premium' })
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.keyDown(toggle, { key: ' ' })).toBe(false)
    expect(fireEvent.keyDown(toggle, { key: 'Enter' })).toBe(false)
    expect(fireEvent.keyDown(toggle, { key: 'a' })).toBe(true)
  })
})
