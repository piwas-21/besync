import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockGetMyProfile = jest.fn();
const mockPutSensitive = jest.fn();
const mockDeleteSensitive = jest.fn();
const mockUpdateProfile = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    putSensitive: (...a: unknown[]) => mockPutSensitive(...a),
    deleteSensitive: (...a: unknown[]) => mockDeleteSensitive(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
    getOptions: () => Promise.reject(new Error('offline')),
  },
}));

import { SensitiveDetailsScreen } from '../SensitiveDetailsScreen';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

const renderScreen = async (profile: Record<string, unknown> = {}) => {
  mockGetMyProfile.mockResolvedValue({ id: 'p1', ...profile });
  render(
    <ThemeProvider scheme="light">
      <SensitiveDetailsScreen />
    </ThemeProvider>,
  );
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockPutSensitive.mockImplementation(async (field: string, value: string, visible: boolean) => ({
    field,
    value,
    visible,
    consentedAt: '2026-11-30T10:00:00.000Z',
  }));
  mockDeleteSensitive.mockResolvedValue(undefined);
});
afterEach(() => setLocaleForTests(null));

describe('SensitiveDetailsScreen consent flow', () => {
  it('shows "Not shared" and sends nothing just by opening the screen', async () => {
    await renderScreen();
    expect(screen.getAllByText('Not shared')).toHaveLength(2);
    expect(mockPutSensitive).not.toHaveBeenCalled();
    expect(mockDeleteSensitive).not.toHaveBeenCalled();
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('calls putSensitive only after "I agree, save", with consent step text and the right arguments', async () => {
    await renderScreen();
    press('Add Religion');
    press('Agnostic');
    // Visibility is off by default and nothing was sent yet.
    expect(screen.getByRole('switch', { name: 'Show this on my profile' }).props.accessibilityState.checked).toBe(false);
    press('Continue');
    expect(screen.getByText('Before we save this')).toBeTruthy();
    expect(screen.getByText(/special-category personal data/)).toBeTruthy();
    expect(screen.getByText(/You can remove it at any time/)).toBeTruthy();
    expect(screen.getByText('You are about to save: Religion: Agnostic.')).toBeTruthy();
    expect(screen.getByText('It will not be visible on your profile.')).toBeTruthy();
    expect(mockPutSensitive).not.toHaveBeenCalled();

    press('I agree, save');
    await act(async () => undefined);
    expect(mockPutSensitive).toHaveBeenCalledTimes(1);
    expect(mockPutSensitive).toHaveBeenCalledWith('religion', 'AGNOSTIC', false);
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(screen.getByText('Agnostic. Hidden from your profile.')).toBeTruthy();
  });

  it('sends visible = true only when the person turned the switch on', async () => {
    await renderScreen();
    press('Add Politics');
    press('Centre');
    fireEvent(screen.getByRole('switch', { name: 'Show this on my profile' }), 'valueChange', true);
    press('Continue');
    expect(screen.getByText('It will be visible on your profile.')).toBeTruthy();
    press('I agree, save');
    await act(async () => undefined);
    expect(mockPutSensitive).toHaveBeenCalledWith('politics', 'CENTRE', true);
    expect(screen.getByText('Centre. Visible on your profile.')).toBeTruthy();
  });

  it('cancel and closing the sheet send nothing', async () => {
    await renderScreen();
    press('Add Religion');
    press('Buddhist');
    press('Cancel');
    expect(screen.queryByText('Continue')).toBeNull();

    press('Add Religion');
    press('Buddhist');
    press('Continue');
    fireEvent.press(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(screen.queryByText('I agree, save')).toBeNull();
    expect(mockPutSensitive).not.toHaveBeenCalled();
    expect(screen.getAllByText('Not shared')).toHaveLength(2);
  });

  it('"Prefer not to say" goes through consent, hides the switch and is saved as hidden', async () => {
    await renderScreen();
    press('Add Religion');
    press('Prefer not to say');
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText(/never shown to anyone/)).toBeTruthy();
    press('Continue');
    expect(mockPutSensitive).not.toHaveBeenCalled();
    press('I agree, save');
    await act(async () => undefined);
    expect(mockPutSensitive).toHaveBeenCalledWith('religion', 'PREFER_NOT_TO_SAY', false);
    expect(screen.getByText('Prefer not to say. Saved, never shown to others.')).toBeTruthy();
  });

  it('a failed save keeps the person on the consent step with an error and stores nothing locally', async () => {
    mockPutSensitive.mockRejectedValue({ response: { status: 500 } });
    await renderScreen();
    press('Add Religion');
    press('Sikh');
    press('Continue');
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.getByText(/may not have been saved/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I agree, save' })).toBeTruthy();
    expect(screen.getAllByText('Not shared')).toHaveLength(2);
  });

  it('a save that timed out after the server committed counts as saved: sheet closes, no error', async () => {
    mockPutSensitive.mockRejectedValue(new Error('timeout of 30000ms exceeded'));
    await renderScreen();
    press('Add Religion');
    press('Christian');
    fireEvent(screen.getByRole('switch', { name: 'Show this on my profile' }), 'valueChange', true);
    press('Continue');
    mockGetMyProfile.mockResolvedValue({ id: 'p1', religion: 'CHRISTIAN', religionVisible: true });
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.getByText('Christian. Visible on your profile.')).toBeTruthy();
    expect(screen.queryByText('Before we save this')).toBeNull();
    expect(screen.queryByText(/may not have been saved/)).toBeNull();
  });

  it('a save the server did not apply stays on the consent step and says the choice was not saved', async () => {
    mockPutSensitive.mockRejectedValue({ response: { status: 500 } });
    await renderScreen({ religion: 'ATHEIST', religionVisible: false });
    press('Change Religion');
    press('Christian');
    press('Continue');
    mockGetMyProfile.mockResolvedValue({ id: 'p1', religion: 'ATHEIST', religionVisible: false });
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.getByText('Your choice may not have been saved. Please try again, or open this screen again later to check.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I agree, save' })).toBeTruthy();
    expect(screen.getByText('Atheist. Hidden from your profile.')).toBeTruthy();
  });

  it('a removal that timed out after the server erased it counts as removed', async () => {
    mockDeleteSensitive.mockRejectedValue(new Error('timeout of 30000ms exceeded'));
    await renderScreen({ religion: 'ATHEIST', religionVisible: true });
    press('Remove Religion');
    mockGetMyProfile.mockResolvedValue({ id: 'p1', religion: null, religionVisible: false });
    const confirms = screen.getAllByRole('button', { name: 'Remove' });
    fireEvent.press(confirms[confirms.length - 1]);
    await act(async () => undefined);
    expect(mockDeleteSensitive).toHaveBeenCalledWith('religion');
    expect(screen.queryByText(/We could not remove this/)).toBeNull();
    expect(screen.getAllByText('Not shared')).toHaveLength(2);
  });

  it('when the save and the re-read both fail, the card says the state is unknown', async () => {
    mockPutSensitive.mockRejectedValue(new Error('offline'));
    await renderScreen();
    press('Add Religion');
    press('Sikh');
    press('Continue');
    mockGetMyProfile.mockRejectedValue(new Error('offline'));
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.queryByText('Before we save this')).toBeNull();
    expect(screen.getByText(/We could not check what is saved right now/)).toBeTruthy();
    expect(screen.getAllByText('Not shared')).toHaveLength(1);
    // Consent can still be withdrawn although the state could not be read.
    expect(screen.getByRole('button', { name: 'Remove Religion' })).toBeTruthy();
  });

  it('clears the unknown state after a later successful save', async () => {
    mockPutSensitive.mockRejectedValueOnce(new Error('offline'));
    await renderScreen();
    press('Add Religion');
    press('Sikh');
    press('Continue');
    mockGetMyProfile.mockRejectedValue(new Error('offline'));
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.getByText(/We could not check what is saved right now/)).toBeTruthy();
    press('Add Religion');
    press('Sikh');
    press('Continue');
    press('I agree, save');
    await act(async () => undefined);
    expect(screen.queryByText(/We could not check what is saved right now/)).toBeNull();
    expect(screen.getByText('Sikh. Hidden from your profile.')).toBeTruthy();
  });

  it('a removal the server did not apply returns to the confirm step with the error', async () => {
    mockDeleteSensitive.mockRejectedValue({ response: { status: 500 } });
    await renderScreen({ religion: 'ATHEIST', religionVisible: true });
    mockGetMyProfile.mockResolvedValue({ id: 'p1', religion: 'ATHEIST', religionVisible: true });
    press('Remove Religion');
    fireEvent.press(screen.getAllByRole('button', { name: 'Remove' }).at(-1)!);
    await act(async () => undefined);
    expect(screen.getByText(/This may not have been removed/)).toBeTruthy();
    expect(screen.getByText('Remove Religion?')).toBeTruthy();
    expect(screen.getByText('Atheist. Visible on your profile.')).toBeTruthy();
  });

  it('changing the visibility of a saved value asks for consent again', async () => {
    await renderScreen({ religion: 'ATHEIST', religionVisible: false });
    expect(screen.getByText('Atheist. Hidden from your profile.')).toBeTruthy();
    press('Change Religion');
    fireEvent(screen.getByRole('switch', { name: 'Show this on my profile' }), 'valueChange', true);
    press('Continue');
    expect(mockPutSensitive).not.toHaveBeenCalled();
    press('I agree, save');
    await act(async () => undefined);
    expect(mockPutSensitive).toHaveBeenCalledWith('religion', 'ATHEIST', true);
  });

  it('remove asks for a confirmation, then calls deleteSensitive and clears the state', async () => {
    await renderScreen({ politics: 'LEFT', politicsVisible: true });
    expect(screen.getByText('Left. Visible on your profile.')).toBeTruthy();
    press('Remove Politics');
    expect(screen.getByText('Remove Politics?')).toBeTruthy();
    expect(mockDeleteSensitive).not.toHaveBeenCalled();

    press('Keep it');
    expect(mockDeleteSensitive).not.toHaveBeenCalled();

    press('Remove Politics');
    fireEvent.press(screen.getAllByRole('button', { name: 'Remove' }).at(-1)!);
    await act(async () => undefined);
    expect(mockDeleteSensitive).toHaveBeenCalledTimes(1);
    expect(mockDeleteSensitive).toHaveBeenCalledWith('politics');
    expect(screen.getAllByText('Not shared')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Remove Politics' })).toBeNull();
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    expect(screen.getAllByText('Niet gedeeld')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Geloof toevoegen' })).toBeTruthy();
  });
});
