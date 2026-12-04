/**
 * LanguageSelect persistence
 *
 * The picker stores nothing itself: the real i18next instance with the real language
 * detector options (i18n/languages.ts) remembers the choice, and only for supported codes.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import i18next, { type i18n as I18n } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import LanguageSelect from './LanguageSelect'
import { LANGUAGE_STORAGE_KEY, languageDetection, supportedLanguages } from '../i18n/languages'

const createInstance = async (): Promise<I18n> => {
  const instance = i18next.createInstance()
  await instance
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      fallbackLng: 'en',
      supportedLngs: supportedLanguages,
      detection: languageDetection,
      resources: { en: { common: {} } },
      ns: ['common'],
      defaultNS: 'common',
      react: { useSuspense: false },
    })
  return instance
}

const renderSelect = (instance: I18n) => {
  render(
    <I18nextProvider i18n={instance}>
      <LanguageSelect className="picker" ariaLabel="Language" />
    </I18nextProvider>,
  )
  return screen.getByLabelText('Language') as HTMLSelectElement
}

describe('LanguageSelect persistence through i18next', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('uses the besync-language storage key', () => {
    expect(LANGUAGE_STORAGE_KEY).toBe('besync-language')
    expect(languageDetection.lookupLocalStorage).toBe('besync-language')
    expect(languageDetection.caches).toEqual(['localStorage'])
  })

  it('persists a supported choice without the component writing storage', async () => {
    const instance = await createInstance()
    const select = renderSelect(instance)

    await act(async () => {
      fireEvent.change(select, { target: { value: 'nl' } })
    })

    expect(instance.language).toBe('nl')
    expect(localStorage.getItem('besync-language')).toBe('nl')
  })

  it('restores the stored choice on the next visit', async () => {
    localStorage.setItem('besync-language', 'de')

    const instance = await createInstance()

    expect(instance.language).toBe('de')
  })

  it('does not persist an unsupported value, even if the select is tampered with', async () => {
    const instance = await createInstance()
    const select = renderSelect(instance)
    const option = document.createElement('option')
    option.value = 'xx'
    select.appendChild(option)

    await act(async () => {
      fireEvent.change(select, { target: { value: 'xx' } })
    })

    expect(instance.language).not.toBe('xx')
    expect(localStorage.getItem('besync-language')).not.toBe('xx')
  })

  it('the detector itself ignores an unsupported language', async () => {
    const instance = await createInstance()

    await instance.changeLanguage('xx')

    expect(localStorage.getItem('besync-language')).not.toBe('xx')
  })
})
