import React from 'react';
import { Text, View } from 'react-native';
import { act, configure, fireEvent, render, resetToDefaults, screen, waitFor } from '@testing-library/react-native';

const mockPauseGet = jest.fn();
const mockPauseSet = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/profilePause', () => ({
  profilePauseApi: {
    get: (...a: unknown[]) => mockPauseGet(...a),
    set: (...a: unknown[]) => mockPauseSet(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { track } from '../../../services/analytics';
import { ToastProvider } from '../../../design';
import { ProfilePauseProvider } from '../../../contexts/ProfilePauseContext';
import { useProfilePause } from '../../../hooks/useProfilePause';
import { setLocaleForTests } from '../../../i18n';
import { PauseToggle } from '../PauseToggle';
import { PausedNotice } from '../PausedNotice';

// Cold start: the first render in a fresh jest worker (RN, design system, i18n) can take several seconds
// when many workers compete for the CPU, so the default 1 s waitFor window is too tight (the 30 s test limit
// is the jest `testTimeout`). Every wait here ends as soon as its condition holds.
beforeAll(() => configure({ asyncUtilTimeout: 10000 }));
afterAll(() => resetToDefaults());

const state = (paused: boolean) => ({ paused, pausedAt: paused ? '2026-11-29T10:00:00.000Z' : null });

const Scene = ({
  enabled = true,
  consumers = true,
  more = false,
}: {
  enabled?: boolean;
  consumers?: boolean;
  more?: boolean;
}) => (
  <ProfilePauseProvider enabled={enabled}>
    <ToastProvider>
      {more ? (
        <>
          <PauseToggle />
          <PauseToggle />
          <PauseToggle />
        </>
      ) : null}
      {consumers && !more ? (
        <>
          <View_ id="settings">
            <PauseToggle />
          </View_>
          <View_ id="today">
            <PauseToggle />
          </View_>
          <PausedNotice onDone={jest.fn()} />
        </>
      ) : null}
    </ToastProvider>
  </ProfilePauseProvider>
);

// A plain wrapper so each toggle can be found on its own.
function View_({ id, children }: { id: string; children: React.ReactNode }) {
  return <View testID={id}>{children}</View>;
}

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockPauseGet.mockResolvedValue(state(true));
  mockPauseSet.mockImplementation((paused: boolean) => Promise.resolve(state(paused)));
});

afterEach(() => setLocaleForTests(null));

describe('shared profile pause state', () => {
  it('reads once for two toggles and the notice together', async () => {
    render(<Scene />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityState.checked)).toEqual([true, true]);
  });

  it('Resume in the notice flips both toggles at once, without another read', async () => {
    render(<Scene />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    });

    expect(mockPauseSet).toHaveBeenCalledWith(false);
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityState.checked)).toEqual([false, false]);
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
  });

  it('a toggle in one place shows in the other', async () => {
    mockPauseGet.mockResolvedValue(state(false));
    render(<Scene />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    await act(async () => {
      fireEvent(screen.getAllByRole('switch')[0], 'valueChange', true);
    });
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityState.checked)).toEqual([true, true]);
  });

  it('refresh() after a failed first read reads again and draws the switch', async () => {
    mockPauseGet.mockRejectedValueOnce(new Error('offline'));
    render(<Scene />);
    expect((await screen.findAllByText("We couldn't check this right now.")).length).toBe(2);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(mockPauseGet).toHaveBeenCalledTimes(1);

    mockPauseGet.mockResolvedValueOnce(state(false));
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    });
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    expect(mockPauseGet).toHaveBeenCalledTimes(2);
  });

  it('a consumer mounted after a failed first read does not start its own read', async () => {
    mockPauseGet.mockRejectedValueOnce(new Error('offline'));
    const view = render(<Scene />);
    await screen.findAllByText("We couldn't check this right now.");
    expect(mockPauseGet).toHaveBeenCalledTimes(1);

    // Same provider, new consumers mount.
    view.rerender(<Scene more />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
  });

  it('refresh() issues exactly one GET even with several consumers mounted after a failed read', async () => {
    mockPauseGet.mockRejectedValueOnce(new Error('offline'));
    const view = render(<Scene />);
    await screen.findAllByText("We couldn't check this right now.");
    view.rerender(<Scene more />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(3);

    const before = mockPauseGet.mock.calls.length;
    mockPauseGet.mockResolvedValueOnce(state(false));
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    });
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(3));
    expect(mockPauseGet.mock.calls.length - before).toBe(1);
    // And nothing reads on its own afterwards.
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockPauseGet.mock.calls.length - before).toBe(1);
  });

  it('reads again after an unmount and remount of the provider (StrictMode shape)', async () => {
    let resolveRead: (v: unknown) => void = () => undefined;
    mockPauseGet.mockReturnValueOnce(new Promise((r) => (resolveRead = r)));
    const first = render(<Scene />);
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
    first.unmount();

    mockPauseGet.mockResolvedValueOnce(state(false));
    render(<Scene />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    expect(mockPauseGet).toHaveBeenCalledTimes(2);
    await act(async () => resolveRead(state(true)));
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityState.checked)).toEqual([false, false]);
  });

  it('does not track a write that lands after logout', async () => {
    let resolveSet: (v: unknown) => void = () => undefined;
    mockPauseSet.mockReturnValueOnce(new Promise((r) => (resolveSet = r)));
    let setPaused: (v: boolean) => Promise<boolean> = async () => false;
    const Grab = () => {
      setPaused = useProfilePause().setPaused;
      return null;
    };
    const view = render(
      <ProfilePauseProvider enabled>
        <Grab />
      </ProfilePauseProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = setPaused(true);
    });
    view.rerender(
      <ProfilePauseProvider enabled={false}>
        <Grab />
      </ProfilePauseProvider>,
    );
    await act(async () => {
      resolveSet(state(true));
      await done;
    });
    expect(track).not.toHaveBeenCalled();
  });

  it('does not read while no consumer is mounted, and reads when the first one arrives', async () => {
    const view = render(<Scene consumers={false} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockPauseGet).not.toHaveBeenCalled();

    view.rerender(<Scene consumers />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
  });

  it('drops the state when the provider is disabled (logout) and reads fresh after the next sign-in', async () => {
    const view = render(<Scene />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));

    view.rerender(<Scene enabled={false} consumers={false} />);
    mockPauseGet.mockResolvedValue(state(false));
    view.rerender(<Scene enabled consumers />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(2));
    expect(mockPauseGet).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityState.checked)).toEqual([false, false]);
  });

  it('ignores a read that lands after logout', async () => {
    let resolveRead: (v: unknown) => void = () => undefined;
    mockPauseGet.mockReturnValue(new Promise((r) => (resolveRead = r)));
    const Probe = () => {
      const { paused, known } = useProfilePause();
      return <Text>{`${known}:${String(paused)}`}</Text>;
    };
    const view = render(
      <ProfilePauseProvider enabled>
        <Probe />
      </ProfilePauseProvider>,
    );
    view.rerender(
      <ProfilePauseProvider enabled={false}>
        <Probe />
      </ProfilePauseProvider>,
    );
    await act(async () => {
      resolveRead(state(true));
      await Promise.resolve();
    });
    expect(screen.getByText('false:null')).toBeTruthy();
  });

  it('refuses to be used without a provider', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const Lonely = () => {
      useProfilePause();
      return null;
    };
    expect(() => render(<Lonely />)).toThrow(/ProfilePauseProvider/);
    spy.mockRestore();
  });
});
