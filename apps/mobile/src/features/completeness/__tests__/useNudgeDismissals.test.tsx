import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useNudgeDismissals } from '../useNudgeDismissals';

let mockUserId: string | undefined = 'u1';
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUserId === undefined ? null : { id: mockUserId } }),
}));

const mockStore = new Map<string, string>();
const mockGetItem = jest.fn(async (key: string) => mockStore.get(key) ?? null);
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: (...a: [string]) => mockGetItem(...a),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

const Probe = () => {
  const { dismissals } = useNudgeDismissals();
  return <Text testID="state">{dismissals === null ? 'null' : JSON.stringify(dismissals)}</Text>;
};
const state = () => screen.getByTestId('state').props.children;

beforeEach(() => {
  mockStore.clear();
  mockGetItem.mockClear();
  mockGetItem.mockImplementation(async (key: string) => mockStore.get(key) ?? null);
  mockUserId = 'u1';
});

describe('useNudgeDismissals per account (T-200)', () => {
  it('stays null and reads nothing without a signed-in user', () => {
    mockUserId = undefined;
    render(<Probe />);
    expect(state()).toBe('null');
    expect(mockGetItem).not.toHaveBeenCalled();
  });

  it('reads the signed-in user key and reloads for the next user, never showing the previous map', async () => {
    mockStore.set('besync.completeness.nudgeDismissed.u1', JSON.stringify({ bio: 1 }));
    const view = render(<Probe />);
    await waitFor(() => expect(state()).toBe('{"bio":1}'));
    mockUserId = 'u2';
    view.rerender(<Probe />);
    await waitFor(() => expect(state()).toBe('{}'));
  });

  it('ignores a load that resolves after the user changed', async () => {
    let releaseU1: (value: string) => void = () => undefined;
    mockGetItem.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          releaseU1 = resolve;
        }),
    );
    mockStore.set('besync.completeness.nudgeDismissed.u2', JSON.stringify({ job: 2 }));
    const view = render(<Probe />);
    mockUserId = 'u2';
    view.rerender(<Probe />);
    await waitFor(() => expect(state()).toBe('{"job":2}'));
    releaseU1(JSON.stringify({ bio: 99 }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state()).toBe('{"job":2}');
  });
});
