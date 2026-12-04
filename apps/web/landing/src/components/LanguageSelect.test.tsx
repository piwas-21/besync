/**
 * LanguageSelect Tests
 *
 * The picker switches language and stores the choice only for supported codes.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const changeLanguage = vi.fn()
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', changeLanguage },
  }),
}))

import LanguageSelect from './LanguageSelect'

const renderSelect = () => {
  render(<LanguageSelect className="picker" ariaLabel="Language" />)
  return screen.getByLabelText('Language') as HTMLSelectElement
}

/** jsdom ignores values with no matching option, so add one to simulate a forged change. */
const addOption = (select: HTMLSelectElement, value: string) => {
  const option = document.createElement('option')
  option.value = value
  select.appendChild(option)
}

describe('LanguageSelect', () => {
  beforeEach(() => {
    changeLanguage.mockReset()
    localStorage.clear()
  })

  it('switches language and stores a supported code', () => {
    const select = renderSelect()
    fireEvent.change(select, { target: { value: 'nl' } })
    expect(changeLanguage).toHaveBeenCalledWith('nl')
    expect(localStorage.getItem('besync-language')).toBe('nl')
  })

  it('ignores a value that is not a supported code', () => {
    const select = renderSelect()
    addOption(select, 'xx')
    fireEvent.change(select, { target: { value: 'xx' } })
    expect(changeLanguage).not.toHaveBeenCalled()
    expect(localStorage.getItem('besync-language')).toBeNull()
  })

  it('ignores inherited object keys and empty values', () => {
    const select = renderSelect()
    for (const value of ['__proto__', 'constructor', '']) {
      addOption(select, value)
      fireEvent.change(select, { target: { value } })
    }
    expect(changeLanguage).not.toHaveBeenCalled()
    expect(localStorage.getItem('besync-language')).toBeNull()
  })
})
