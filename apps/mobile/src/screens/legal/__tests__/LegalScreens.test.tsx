import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrivacyPolicyScreen } from '../PrivacyPolicyScreen';
import { TermsOfServiceScreen } from '../TermsOfServiceScreen';
import { PRIVACY_DOCUMENT, TERMS_DOCUMENT } from '../../../features/legal/documents';
import { ThemeContext } from '../../../design/ThemeContext';
import { createTheme } from '../../../design';
import { setLocaleForTests, t } from '../../../i18n';

jest.setTimeout(20000);

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('legal screens', () => {
  it('renders the privacy policy with every section heading and the last-updated date', () => {
    render(<PrivacyPolicyScreen />);
    expect(screen.getByRole('header', { name: 'Privacy Policy' })).toBeTruthy();
    expect(screen.getByText('Last updated: February 7, 2026')).toBeTruthy();
    for (const section of PRIVACY_DOCUMENT.sections) {
      expect(screen.getByRole('header', { name: t(section.title) })).toBeTruthy();
    }
    expect(screen.getByText(/privacy@besync\.app\./)).toBeTruthy();
  });

  it('renders the terms of service with every section heading', () => {
    render(<TermsOfServiceScreen />);
    expect(screen.getByRole('header', { name: 'Terms of Service' })).toBeTruthy();
    for (const section of TERMS_DOCUMENT.sections) {
      expect(screen.getByRole('header', { name: t(section.title) })).toBeTruthy();
    }
  });

  it('goes back through navigation, and survives a missing navigation prop', () => {
    const goBack = jest.fn();
    const { unmount } = render(<TermsOfServiceScreen navigation={{ goBack }} />);
    fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(goBack).toHaveBeenCalledTimes(1);
    unmount();
    render(<PrivacyPolicyScreen />);
    expect(() => fireEvent.press(screen.getByRole('button', { name: 'Go back' }))).not.toThrow();
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    render(<PrivacyPolicyScreen />);
    expect(screen.getByRole('header', { name: 'Privacybeleid' })).toBeTruthy();
    expect(screen.getByText('Laatst bijgewerkt: 7 februari 2026')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ga terug' })).toBeTruthy();
    expect(screen.getByRole('header', { name: '1. Inleiding' })).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('paints the %s theme background', (scheme) => {
    const theme = createTheme(scheme, false);
    const { toJSON } = render(
      <ThemeContext.Provider value={theme}>
        <TermsOfServiceScreen />
      </ThemeContext.Provider>,
    );
    const root = toJSON() as unknown as { props: { style: { backgroundColor?: string } } };
    expect(root.props.style).toMatchObject({ backgroundColor: theme.colors.bg });
  });
});
