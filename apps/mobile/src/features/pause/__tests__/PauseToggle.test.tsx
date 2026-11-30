import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPauseGet = jest.fn();
const mockPauseSet = jest.fn();
const mockPassPause = jest.fn();
const mockPassResume = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/profilePause', () => ({
  profilePauseApi: {
    get: (...a: unknown[]) => mockPauseGet(...a),
    set: (...a: unknown[]) => mockPauseSet(...a),
  },
}));
jest.mock('../../../api/subscription', () => ({
  subscriptionApi: {
    pause: (...a: unknown[]) => mockPassPause(...a),
    resume: (...a: unknown[]) => mockPassResume(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { ToastProvider } from '../../../design';
import { ProfilePauseProvider } from '../../../contexts/ProfilePauseContext';
import { PauseToggle } from '../PauseToggle';
import { setLocaleForTests } from '../../../i18n';

const renderToggle = () =>
  render(
    <ProfilePauseProvider enabled>
      <ToastProvider>
        <PauseToggle />
      </ToastProvider>
    </ProfilePauseProvider>,
  );

const state = (paused: boolean) => ({ paused, pausedAt: paused ? '2026-11-29T10:00:00.000Z' : null });

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockPauseGet.mockResolvedValue(state(false));
  mockPauseSet.mockImplementation((paused: boolean) => Promise.resolve(state(paused)));
});

afterEach(() => setLocaleForTests(null));

describe('PauseToggle', () => {
  it('says that chats you already have continue', async () => {
    renderToggle();
    expect(await screen.findByRole('switch', { name: 'Hide my profile' })).toBeTruthy();
    expect(screen.getByText(/Your chats stay open/)).toBeTruthy();
  });

  it('turns the pause on, shows the paused state, and calls the profile pause API with true', async () => {
    renderToggle();
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(screen.getByText('Your profile is visible to new people.')).toBeTruthy();

    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });

    expect(mockPauseSet).toHaveBeenCalledWith(true);
    const after = screen.getByRole('switch', { name: 'Hide my profile' });
    expect(after.props.accessibilityState.checked).toBe(true);
    expect(after.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText('Your profile is hidden from new people.')).toBeTruthy();
  });

  it('turns the pause off again with false', async () => {
    mockPauseGet.mockResolvedValue(state(true));
    renderToggle();
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    await act(async () => {
      fireEvent(toggle, 'valueChange', false);
    });
    expect(mockPauseSet).toHaveBeenCalledWith(false);
    expect(screen.getByRole('switch', { name: 'Hide my profile' }).props.accessibilityState.checked).toBe(false);
  });

  it('rolls the switch back and shows an error toast when saving fails', async () => {
    mockPauseSet.mockRejectedValue(new Error('offline'));
    renderToggle();
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });
    expect(mockPauseSet).toHaveBeenCalledWith(true);
    expect(screen.getByRole('switch', { name: 'Hide my profile' }).props.accessibilityState.checked).toBe(false);
    expect(await screen.findByText("Couldn't change this. Please try again.")).toBeTruthy();
  });

  it('is not drawn as "off" while the first read has not answered', async () => {
    mockPauseGet.mockReturnValue(new Promise(() => undefined));
    renderToggle();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByTestId('pause-loading')).toBeTruthy();
    expect(screen.queryByText('Your profile is visible to new people.')).toBeNull();
  });

  it('is not drawn as "off" when the first read failed, and offers a retry that brings the switch', async () => {
    mockPauseGet.mockRejectedValueOnce(new Error('offline'));
    renderToggle();
    expect(await screen.findByText("We couldn't check this right now.")).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();

    mockPauseGet.mockResolvedValueOnce(state(true));
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    expect(mockPauseGet).toHaveBeenCalledTimes(2);
  });

  it('never touches the Premium pass freeze', async () => {
    renderToggle();
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });
    await act(async () => {
      fireEvent(screen.getByRole('switch', { name: 'Hide my profile' }), 'valueChange', false);
    });
    expect(mockPauseSet).toHaveBeenCalledTimes(2);
    expect(mockPassPause).not.toHaveBeenCalled();
    expect(mockPassResume).not.toHaveBeenCalled();
  });

  it('speaks Dutch on a Dutch device', async () => {
    setLocaleForTests('nl');
    renderToggle();
    expect(await screen.findByRole('switch', { name: 'Verberg mijn profiel' })).toBeTruthy();
    expect(screen.getByText(/Je chats blijven open/)).toBeTruthy();
  });
});
