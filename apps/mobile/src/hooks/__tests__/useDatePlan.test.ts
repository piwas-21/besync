import { AppState } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';

const newSocket = () => ({ on: jest.fn(), off: jest.fn() });
let mockSocket = newSocket();
const mockFocusHandlers: (() => void)[] = [];
const mockNavigation = {
  addListener: (event: string, cb: () => void) => {
    if (event === 'focus') mockFocusHandlers.push(cb);
    return () => {
      const i = mockFocusHandlers.indexOf(cb);
      if (i >= 0) mockFocusHandlers.splice(i, 1);
    };
  },
};

jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }));

jest.mock('../../api/datePlan', () => ({
  datePlanApi: {
    getAvailability: jest.fn(),
    setAvailability: jest.fn(),
    getPlan: jest.fn(),
    propose: jest.fn(),
    accept: jest.fn(),
    decline: jest.fn(),
    cancel: jest.fn(),
    setCheckIn: jest.fn(),
    removeCheckIn: jest.fn(),
  },
}));
jest.mock('../../services/chatSocket', () => ({
  WS_EVENTS: { DATE_PLAN_UPDATED: 'date_plan_updated' },
  getChatSocket: jest.fn(async () => mockSocket),
}));

import { mapDatePlanError, useDatePlan } from '../useDatePlan';

const mockApi = jest.requireMock('../../api/datePlan').datePlanApi as Record<string, jest.Mock>;

const plan = (extra: Record<string, unknown> = {}) => ({
  id: 'p1',
  conversationId: 'c1',
  proposedBy: 'other',
  state: 'PROPOSED',
  date: '2026-12-05',
  time: '19:30',
  startsAt: '2026-12-05T18:30:00.000Z',
  place: 'Cafe',
  note: null,
  cancelReasonKey: null,
  cancelledBy: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...extra,
});
const availability = { myDates: ['2026-12-05'], overlap: ['2026-12-05'] };
const apiError = (status: number, code: string) => ({ response: { status, data: { code } } });

const socketHandler = (sock: ReturnType<typeof newSocket> = mockSocket) => {
  const calls = sock.on.mock.calls.filter((c: unknown[]) => c[0] === 'date_plan_updated');
  return calls[calls.length - 1][1] as (payload: unknown) => void;
};

const render = (myUserId: string | undefined = 'me') =>
  renderHook(() => useDatePlan('c1', myUserId));

let appStateHandler: ((state: string) => void) | undefined;

/** Rendered and loaded, with the socket listener attached. */
const renderLoaded = async (myUserId: string | undefined = 'me') => {
  const hook = render(myUserId);
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await waitFor(() => expect(mockSocket.on).toHaveBeenCalled());
  return hook;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSocket = newSocket();
  mockFocusHandlers.length = 0;
  appStateHandler = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as unknown as typeof AppState.addEventListener);
  mockApi.getAvailability.mockResolvedValue(availability);
  mockApi.getPlan.mockResolvedValue(plan());
});

describe('useDatePlan loading', () => {
  it('loads availability and the plan', async () => {
    const { result } = await renderLoaded();
    expect(result.current.availability).toEqual(availability);
    expect(result.current.plan).toMatchObject({ id: 'p1', state: 'PROPOSED' });
    expect(result.current.error).toBeNull();
  });

  it('has no plan when the server has none', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result } = await renderLoaded();
    expect(result.current.plan).toBeNull();
  });

  it('reports an error key when the first load fails', async () => {
    mockApi.getAvailability.mockRejectedValue(apiError(409, 'CONVERSATION_CLOSED'));
    const { result } = render();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('conversation_closed');
  });
});

describe('useDatePlan socket updates', () => {
  it('ignores an update for another conversation', async () => {
    const { result } = await renderLoaded();
    act(() =>
      socketHandler()({
        conversationId: 'other-conv',
        plan: plan({ id: 'x', conversationId: 'other-conv', state: 'CONFIRMED' }),
      })
    );
    expect(result.current.plan).toMatchObject({ id: 'p1', state: 'PROPOSED' });
  });

  it('replaces the plan but keeps its own check-in (the payload never has one)', async () => {
    const checkIn = { at: '2026-12-05T21:00:00+01:00', sent: false };
    mockApi.getPlan.mockResolvedValue(plan({ state: 'CONFIRMED', checkIn }));
    const { result } = await renderLoaded();

    act(() =>
      socketHandler()({
        conversationId: 'c1',
        plan: plan({ state: 'CONFIRMED', place: 'Park' }),
      })
    );

    expect(result.current.plan).toMatchObject({ place: 'Park', state: 'CONFIRMED', checkIn });
  });

  it('shows a new plan from the socket and detaches on unmount', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result, unmount } = await renderLoaded();
    act(() => socketHandler()({ conversationId: 'c1', plan: plan() }));
    expect(result.current.plan?.id).toBe('p1');

    unmount();
    expect(mockSocket.off).toHaveBeenCalledWith('date_plan_updated', expect.any(Function));
  });
});

describe('useDatePlan socket replacement (stacked threads)', () => {
  it('binds the listeners again to the new socket on focus and reloads the plan', async () => {
    const { result } = await renderLoaded();
    const first = mockSocket;

    // Thread B opened and unmounted: the shared socket was dropped and is rebuilt on demand.
    mockSocket = newSocket();
    mockApi.getPlan.mockClear();
    mockApi.getPlan.mockResolvedValue(plan({ place: 'Reloaded' }));
    await act(async () => mockFocusHandlers.forEach((h) => h()));

    expect(first.off).toHaveBeenCalledWith('date_plan_updated', expect.any(Function));
    expect(mockSocket.on).toHaveBeenCalledWith('date_plan_updated', expect.any(Function));
    await waitFor(() => expect(result.current.plan?.place).toBe('Reloaded'));

    act(() =>
      socketHandler()({ conversationId: 'c1', plan: plan({ state: 'CONFIRMED', place: 'Park' }) })
    );
    expect(result.current.plan).toMatchObject({ state: 'CONFIRMED', place: 'Park' });
  });

  it('binds again when the app returns to the foreground', async () => {
    await renderLoaded();
    mockSocket = newSocket();
    await act(async () => appStateHandler?.('active'));
    expect(mockSocket.on).toHaveBeenCalledWith('date_plan_updated', expect.any(Function));
  });

  it('does not bind twice to the same socket', async () => {
    await renderLoaded();
    await act(async () => mockFocusHandlers.forEach((h) => h()));
    const bound = mockSocket.on.mock.calls.filter((c: unknown[]) => c[0] === 'date_plan_updated');
    expect(bound).toHaveLength(1);
  });

  it('removes the focus listener on unmount', async () => {
    const { unmount } = await renderLoaded();
    expect(mockFocusHandlers).toHaveLength(1);
    unmount();
    expect(mockFocusHandlers).toHaveLength(0);
  });
});

describe('useDatePlan in-flight guard', () => {
  it('sends one request for a double tap', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result } = await renderLoaded();
    let resolve!: (v: unknown) => void;
    mockApi.propose.mockImplementation(() => new Promise((r) => (resolve = r)));
    const input = { date: '2026-12-05', time: '19:30', place: 'Cafe' };

    let results: boolean[] = [];
    await act(async () => {
      const first = result.current.propose(input);
      const second = result.current.propose(input);
      resolve({ plan: plan({ proposedBy: 'me' }) });
      results = await Promise.all([first, second]);
    });

    expect(mockApi.propose).toHaveBeenCalledTimes(1);
    expect(results).toEqual([true, false]);
    expect(result.current.busy).toBe(false);
  });

  it('allows a new action once the previous one finished', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result } = await renderLoaded();
    mockApi.propose.mockResolvedValue({ plan: plan() });
    const input = { date: '2026-12-05', time: '19:30', place: 'Cafe' };
    await act(async () => {
      await result.current.propose(input);
    });
    await act(async () => {
      await result.current.propose(input);
    });
    expect(mockApi.propose).toHaveBeenCalledTimes(2);
  });

  it('resets busy and the guard when the conversation changes', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result, rerender } = renderHook(
      (p: { id: string }) => useDatePlan(p.id, 'me'),
      { initialProps: { id: 'c1' } }
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockApi.propose.mockImplementation(() => new Promise(() => undefined)); // never settles
    const input = { date: '2026-12-05', time: '19:30', place: 'Cafe' };
    act(() => {
      void result.current.propose(input);
    });
    expect(result.current.busy).toBe(true);

    rerender({ id: 'c2' });
    await waitFor(() => expect(result.current.busy).toBe(false));
    await waitFor(() => expect(result.current.loading).toBe(false));

    mockApi.propose.mockResolvedValue({ plan: plan({ conversationId: 'c2' }) });
    await act(async () => {
      await result.current.propose(input);
    });
    expect(mockApi.propose).toHaveBeenLastCalledWith('c2', input);
  });
});

describe('useDatePlan actions', () => {
  it('maps a 429 on availability to availability_limit', async () => {
    const { result } = await renderLoaded();
    mockApi.setAvailability.mockRejectedValue(apiError(429, 'AVAILABILITY_CHANGE_LIMIT'));

    let ok = true;
    await act(async () => {
      ok = await result.current.setDates(['2026-12-06']);
    });

    expect(ok).toBe(false);
    expect(result.current.error).toBe('availability_limit');
  });

  it('stores the new availability', async () => {
    const { result } = await renderLoaded();
    const next = { myDates: ['2026-12-06'], overlap: [] };
    mockApi.setAvailability.mockResolvedValue(next);
    await act(async () => {
      await result.current.setDates(['2026-12-06']);
    });
    expect(mockApi.setAvailability).toHaveBeenCalledWith('c1', ['2026-12-06']);
    expect(result.current.availability).toEqual(next);
  });

  it('proposes and shows the plan; a date outside the overlap reloads availability', async () => {
    mockApi.getPlan.mockResolvedValue(null);
    const { result } = await renderLoaded();
    const input = { date: '2026-12-05', time: '19:30', place: 'Cafe' };

    mockApi.propose.mockResolvedValueOnce({ plan: plan({ proposedBy: 'me' }) });
    await act(async () => {
      await result.current.propose(input);
    });
    expect(mockApi.propose).toHaveBeenCalledWith('c1', input);
    expect(result.current.plan?.proposedBy).toBe('me');

    mockApi.getAvailability.mockClear();
    mockApi.propose.mockRejectedValueOnce(apiError(409, 'DATE_NOT_IN_OVERLAP'));
    await act(async () => {
      await result.current.propose(input);
    });
    expect(result.current.error).toBe('date_not_in_overlap');
    expect(mockApi.getAvailability).toHaveBeenCalledTimes(1);
  });

  it('lets the other person accept and decline', async () => {
    const { result } = await renderLoaded('me'); // plan was proposed by "other"
    expect(result.current.canAnswer).toBe(true);

    mockApi.accept.mockResolvedValue({ plan: plan({ state: 'CONFIRMED' }) });
    await act(async () => {
      await result.current.accept();
    });
    expect(mockApi.accept).toHaveBeenCalledWith('c1', 'p1');
    expect(result.current.plan?.state).toBe('CONFIRMED');
  });

  it('does not call accept or decline for the proposer', async () => {
    mockApi.getPlan.mockResolvedValue(plan({ proposedBy: 'me' }));
    const { result } = await renderLoaded('me');
    expect(result.current.canAnswer).toBe(false);

    let accepted = true;
    let declined = true;
    await act(async () => {
      accepted = await result.current.accept();
      declined = await result.current.decline();
    });
    expect(accepted).toBe(false);
    expect(declined).toBe(false);
    expect(mockApi.accept).not.toHaveBeenCalled();
    expect(mockApi.decline).not.toHaveBeenCalled();
  });

  it('maps a conflict on accept to plan_not_open and reloads the plan', async () => {
    const { result } = await renderLoaded();
    mockApi.accept.mockRejectedValue(apiError(409, 'DATE_PLAN_NOT_OPEN'));
    mockApi.getPlan.mockClear();
    mockApi.getPlan.mockResolvedValue(plan({ state: 'CANCELLED' }));

    await act(async () => {
      await result.current.accept();
    });

    await waitFor(() => expect(result.current.plan?.state).toBe('CANCELLED'));
    expect(result.current.error).toBe('plan_not_open');
  });

  it('cancels with a reason', async () => {
    mockApi.getPlan.mockResolvedValue(plan({ state: 'CONFIRMED' }));
    const { result } = await renderLoaded();
    mockApi.cancel.mockResolvedValue({
      plan: plan({ state: 'CANCELLED', cancelReasonKey: 'reschedule' }),
    });
    await act(async () => {
      await result.current.cancel('reschedule');
    });
    expect(mockApi.cancel).toHaveBeenCalledWith('c1', 'p1', 'reschedule');
    expect(result.current.plan?.state).toBe('CANCELLED');
  });

  it('sets and removes the check-in', async () => {
    mockApi.getPlan.mockResolvedValue(plan({ state: 'CONFIRMED' }));
    const { result } = await renderLoaded();
    const at = '2026-12-05T21:00:00+01:00';

    mockApi.setCheckIn.mockResolvedValue(plan({ state: 'CONFIRMED', checkIn: { at, sent: false } }));
    await act(async () => {
      await result.current.setCheckIn(at);
    });
    expect(mockApi.setCheckIn).toHaveBeenCalledWith('c1', 'p1', at);
    expect(result.current.plan?.checkIn).toEqual({ at, sent: false });

    mockApi.removeCheckIn.mockResolvedValue(plan({ state: 'CONFIRMED', checkIn: null }));
    await act(async () => {
      await result.current.removeCheckIn();
    });
    expect(result.current.plan?.checkIn).toBeNull();
  });

  it('clears the error with clearError', async () => {
    const { result } = await renderLoaded();
    mockApi.setAvailability.mockRejectedValue(apiError(429, 'AVAILABILITY_CHANGE_LIMIT'));
    await act(async () => {
      await result.current.setDates(['2026-12-06']);
    });
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });
});

describe('mapDatePlanError', () => {
  it.each([
    [apiError(429, 'AVAILABILITY_CHANGE_LIMIT'), 'availability_limit'],
    [apiError(429, 'AVAILABILITY_DATE_LIMIT'), 'availability_date_limit'],
    [apiError(409, 'AVAILABILITY_DATE_LIMIT'), 'unknown'],
    [{ response: { status: 429, data: {} } }, 'availability_limit'],
    [apiError(409, 'DATE_NOT_IN_OVERLAP'), 'date_not_in_overlap'],
    [apiError(409, 'DATE_PLAN_NOT_OPEN'), 'plan_not_open'],
    [apiError(409, 'ONLY_OTHER_CAN_ANSWER'), 'only_other_can_answer'],
    [apiError(409, 'CONVERSATION_CLOSED'), 'conversation_closed'],
    [apiError(500, 'SOMETHING_ELSE'), 'unknown'],
    [new Error('network'), 'unknown'],
    [undefined, 'unknown'],
  ])('maps %j to %s', (err, key) => {
    expect(mapDatePlanError(err)).toBe(key);
  });
});
