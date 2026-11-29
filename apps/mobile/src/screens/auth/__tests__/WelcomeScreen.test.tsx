import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../components/SocialSignInSection', () => ({ SocialSignInSection: () => null }));

import { WelcomeScreen } from '../WelcomeScreen';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const renderScreen = () =>
  render(
    <WelcomeScreen
      {...({ navigation, route: { key: 'Welcome', name: 'Welcome' } } as unknown as React.ComponentProps<
        typeof WelcomeScreen
      >)}
    />,
  );

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('WelcomeScreen', () => {
  it('offers email sign-up (not phone) and opens the Register form', () => {
    renderScreen();
    expect(screen.queryByText(/phone/i)).toBeNull();
    // Visible text is not everything: no element may announce a phone option through its accessibility
    // label, hint or value either (the icon stand-in passes these props through).
    const announcesPhone = screen.UNSAFE_root.findAll(
      (node) =>
        typeof node.type === 'string' &&
        [
          node.props.accessibilityLabel,
          node.props.accessibilityHint,
          node.props['aria-label'],
          node.props.accessibilityValue?.text,
        ].some(
          (v) => typeof v === 'string' && /phone/i.test(v),
        ),
    );
    expect(announcesPhone).toHaveLength(0);
    expect(screen.queryByLabelText(/phone/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /phone/i })).toBeNull();
    fireEvent.press(screen.getByLabelText('Create account with email'));
    expect(navigation.navigate).toHaveBeenCalledWith('Register');
  });

  it('keeps Sign in with email for login', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Sign in with email'));
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
  });

  it('renders the Dutch label', () => {
    setLocaleForTests('nl');
    renderScreen();
    expect(screen.getByLabelText('Account maken met e-mail')).toBeTruthy();
  });
});
