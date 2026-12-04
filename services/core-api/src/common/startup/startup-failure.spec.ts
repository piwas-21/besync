import {
  STARTUP_FAILURE_FLUSH_MS,
  StartupFailureDeps,
  handleStartupFailure,
} from './startup-failure';

import { asPromise } from '../async/as-promise';
function makeDeps(overrides: Partial<StartupFailureDeps> = {}) {
  const calls: string[] = [];
  const deps: StartupFailureDeps = {
    logger: { error: jest.fn(() => calls.push('log')) },
    monitoringEnabled: false,
    capture: jest.fn(() => calls.push('capture')),
    flush: jest.fn(() =>
      asPromise(() => {
        calls.push('flush');
        return true;
      })
    ),
    exit: jest.fn(() => calls.push('exit')),
    ...overrides,
  };
  return { deps, calls };
}

describe('handleStartupFailure', () => {
  it('logs the error with its stack and exits with code 1', async () => {
    const { deps, calls } = makeDeps();
    const error = new Error('JWT_SECRET is not set');

    await handleStartupFailure(error, deps);

    expect(deps.logger.error).toHaveBeenCalledWith(
      'Startup failed: JWT_SECRET is not set',
      error.stack
    );
    expect(deps.exit).toHaveBeenCalledWith(1);
    expect(calls).toEqual(['log', 'exit']);
  });

  it('does not touch Sentry when monitoring is off', async () => {
    const { deps } = makeDeps();

    await handleStartupFailure(new Error('boom'), deps);

    expect(deps.capture).not.toHaveBeenCalled();
    expect(deps.flush).not.toHaveBeenCalled();
  });

  it('reports to Sentry and flushes before exiting when monitoring is on', async () => {
    const { deps, calls } = makeDeps({ monitoringEnabled: true });
    const error = new Error('boom');

    await handleStartupFailure(error, deps);

    expect(deps.capture).toHaveBeenCalledWith(error);
    expect(deps.flush).toHaveBeenCalledWith(STARTUP_FAILURE_FLUSH_MS);
    expect(calls).toEqual(['log', 'capture', 'flush', 'exit']);
  });

  it('still exits when the Sentry flush fails', async () => {
    const { deps } = makeDeps({
      monitoringEnabled: true,
      flush: jest.fn(() =>
        asPromise(() => {
          throw new Error('network down');
        })
      ),
    });

    await handleStartupFailure(new Error('boom'), deps);

    expect(deps.exit).toHaveBeenCalledWith(1);
  });

  it('still exits when the Sentry capture throws', async () => {
    const { deps } = makeDeps({
      monitoringEnabled: true,
      capture: jest.fn(() => {
        throw new Error('sdk broken');
      }),
    });

    await handleStartupFailure(new Error('boom'), deps);

    expect(deps.exit).toHaveBeenCalledWith(1);
  });

  it('handles a rejection that is not an Error', async () => {
    const { deps } = makeDeps();

    await handleStartupFailure('plain string', deps);

    expect(deps.logger.error).toHaveBeenCalledWith('Startup failed: plain string', undefined);
    expect(deps.exit).toHaveBeenCalledWith(1);
  });
});
