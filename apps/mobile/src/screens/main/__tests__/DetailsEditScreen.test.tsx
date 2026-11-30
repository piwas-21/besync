import React from 'react';
import { ScrollView } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockGetMyProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockPutSensitive = jest.fn();

let mockRouteParams: { section?: string } | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: mockNavigate }),
  useRoute: () => ({ params: mockRouteParams }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
    putSensitive: (...a: unknown[]) => mockPutSensitive(...a),
    getOptions: () => Promise.reject(new Error('offline')),
  },
}));

import { DetailsEditScreen } from '../DetailsEditScreen';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

const profile = {
  id: 'p1',
  heightCm: 180,
  jobTitle: 'Designer',
  exercise: 'ACTIVE',
  interests: ['hiking'],
  languages: ['nl'],
  religion: 'AGNOSTIC',
  religionVisible: true,
};

const renderScreen = async (data: Record<string, unknown> = profile) => {
  mockGetMyProfile.mockResolvedValue(data);
  const view = render(
    <ThemeProvider scheme="light">
      <DetailsEditScreen />
    </ThemeProvider>,
  );
  await act(async () => undefined);
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = undefined;
  setLocaleForTests('en');
  mockUpdateProfile.mockResolvedValue({});
});
afterEach(() => setLocaleForTests(null));

// Calls the header's own onLayout: fireEvent would bubble to the KeyboardAvoidingView handler.
const layoutOf = (title: string, y: number) =>
  act(() => {
    screen.getByRole('header', { name: title }).props.onLayout({ nativeEvent: { layout: { x: 0, y, width: 300, height: 30 } } });
  });

describe('DetailsEditScreen', () => {
  it('loads the profile into the fields', async () => {
    await renderScreen();
    expect(screen.getByDisplayValue('180')).toBeTruthy();
    expect(screen.getByDisplayValue('Designer')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Exercises a lot' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('button', { name: 'Hiking' }).props.accessibilityState.selected).toBe(true);
  });

  it('saving without a change sends nothing and closes', async () => {
    await renderScreen();
    press('Save');
    await act(async () => undefined);
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('sends only the changed keys, the height as a number, and never religion or politics', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByDisplayValue('180'), '182');
    press('Drinks socially');
    press('Cooking');
    press('Save');
    await act(async () => undefined);
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    const body = mockUpdateProfile.mock.calls[0][0];
    expect(body).toEqual({ heightCm: 182, drinking: 'SOCIALLY', interests: ['hiking', 'cooking'] });
    expect(typeof body.heightCm).toBe('number');
    expect(Object.keys(body).some((k) => /religion|politics/i.test(k))).toBe(false);
    expect(mockPutSensitive).not.toHaveBeenCalled();
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('clears a single choice with null and a list with []', async () => {
    await renderScreen();
    press('Clear Exercise');
    press('Hiking');
    press('Save');
    await act(async () => undefined);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ exercise: null, interests: [] });
  });

  it('blocks an out-of-range height with a message and sends nothing', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByDisplayValue('180'), '90');
    press('Save');
    await act(async () => undefined);
    expect(screen.getByText('Enter a whole number between 100 and 250 cm.')).toBeTruthy();
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('shows a localized message for a 400, never the raw server text, and stays on the screen', async () => {
    mockUpdateProfile.mockRejectedValue({ response: { status: 400, data: { message: ['interests must contain no more than 5 elements'] } } });
    await renderScreen();
    press('Yoga');
    press('Save');
    await act(async () => undefined);
    expect(screen.getByText('These details could not be saved: Interests. Check them and try again.')).toBeTruthy();
    expect(screen.queryByText(/must contain/)).toBeNull();
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('disables the other interests at the limit and explains why', async () => {
    await renderScreen({ ...profile, interests: ['hiking', 'camping', 'cycling', 'beach'] });
    expect(screen.getByRole('button', { name: 'Yoga' }).props.accessibilityState.disabled).toBe(false);
    press('Yoga');
    expect(screen.getAllByText('5/5').length).toBeGreaterThan(0);
    expect(screen.getByText(/That is the most you can pick \(5\)/)).toBeTruthy();
    const running = screen.getByRole('button', { name: 'Running' });
    expect(running.props.accessibilityState.disabled).toBe(true);
    expect(running.props.accessibilityHint).toBe('Limit reached. Remove another choice first.');
    // A selected one can still be removed.
    expect(screen.getByRole('button', { name: 'Hiking' }).props.accessibilityState.disabled).toBe(false);
  });

  it('keeps emoji out of the accessibility label of an interest', async () => {
    await renderScreen();
    const chip = screen.getByRole('button', { name: 'Hiking' });
    expect(chip.props.accessibilityLabel).toBe('Hiking');
  });

  it('limits "looking for" to three', async () => {
    await renderScreen({ ...profile, lookingFor: ['kindness', 'humour', 'ambition'] });
    expect(screen.getByRole('button', { name: 'Honesty' }).props.accessibilityState.disabled).toBe(true);
  });

  it('opens the sensitive screen from its own row, not from the save', async () => {
    await renderScreen();
    press('Religion and politics');
    expect(mockNavigate).toHaveBeenCalledWith('SensitiveDetails');
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('shows a retry when loading fails', async () => {
    mockGetMyProfile.mockRejectedValueOnce(new Error('offline'));
    render(
      <ThemeProvider scheme="light">
        <DetailsEditScreen />
      </ThemeProvider>,
    );
    await act(async () => undefined);
    expect(screen.getByText('We could not load your details. Please try again.')).toBeTruthy();
    mockGetMyProfile.mockResolvedValue(profile);
    press('Try again');
    await act(async () => undefined);
    expect(screen.getByDisplayValue('Designer')).toBeTruthy();
  });

  describe('section param (T-160)', () => {
    let scrollTo: jest.SpyInstance;
    beforeEach(() => {
      scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => undefined);
    });
    afterEach(() => scrollTo.mockRestore());

    it('scrolls to the requested section once it is laid out', async () => {
      mockRouteParams = { section: 'family' };
      await renderScreen();
      layoutOf('More about you', 900);
      expect(scrollTo).not.toHaveBeenCalled();
      layoutOf('Family', 520);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ y: 512, animated: false });
      layoutOf('Family', 530);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it('scrolls again when a new section arrives on the mounted screen', async () => {
      mockRouteParams = { section: 'family' };
      const view = await renderScreen();
      layoutOf('Family', 520);
      mockRouteParams = { section: 'about' };
      view.rerender(
        <ThemeProvider scheme="light">
          <DetailsEditScreen />
        </ThemeProvider>,
      );
      layoutOf('More about you', 900);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({ y: 892, animated: false });
    });

    it('stays at the top without a param', async () => {
      await renderScreen();
      layoutOf('Family', 520);
      layoutOf('The basics', 100);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});
