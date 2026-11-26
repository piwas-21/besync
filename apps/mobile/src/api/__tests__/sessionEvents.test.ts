import {
  endSession,
  onSessionEnded,
  registerSessionEnder,
  setLoggingOut,
} from '../sessionEvents';

afterEach(() => setLoggingOut(false));

describe('endSession', () => {
  it('runs the ender and notifies listeners once even when called concurrently', async () => {
    let release!: () => void;
    const ender = jest.fn(() => new Promise<void>((r) => (release = r)));
    const listener = jest.fn();
    registerSessionEnder(ender);
    const off = onSessionEnded(listener);

    const a = endSession(); // e.g. REST client
    const b = endSession(); // e.g. chat socket
    release();
    await Promise.all([a, b]);

    expect(ender).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('can end a later session again after the first finished', async () => {
    const ender = jest.fn(async () => undefined);
    registerSessionEnder(ender);
    await endSession();
    await endSession();
    expect(ender).toHaveBeenCalledTimes(2);
  });

  it('does nothing during an intentional logout', async () => {
    const ender = jest.fn(async () => undefined);
    const listener = jest.fn();
    registerSessionEnder(ender);
    const off = onSessionEnded(listener);
    setLoggingOut(true);
    await endSession();
    expect(ender).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('still notifies listeners when the ender throws', async () => {
    const listener = jest.fn();
    registerSessionEnder(async () => {
      throw new Error('boom');
    });
    const off = onSessionEnded(listener);
    await expect(endSession()).rejects.toThrow('boom');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('stops notifying after unsubscribe', async () => {
    const listener = jest.fn();
    registerSessionEnder(async () => undefined);
    onSessionEnded(listener)();
    await endSession();
    expect(listener).not.toHaveBeenCalled();
  });
});
