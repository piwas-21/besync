/**
 * Chat gateway - forced update: a handshake below the minimum app version is refused with
 * `err.data.code` APP_UPDATE_REQUIRED (what the client sees as `connect_error`).
 */

import { ChatGateway } from './chat.gateway';
import { AppVersionPolicy } from '../../../common/app-version/app-version.policy';
import { resolveAppVersionConfig } from '../../../common/app-version/app-version.config';

const policyFor = (values: Record<string, string>) =>
  new AppVersionPolicy(
    resolveAppVersionConfig({ NODE_ENV: 'test', ...values } as NodeJS.ProcessEnv)
  );

const safetyEvents = { onUserBlocked: jest.fn(), onUserRestricted: jest.fn() };
const sessionEvents = { onSessionRevoked: jest.fn() };

type Deps = ConstructorParameters<typeof ChatGateway>;
const dep = <K extends number>(value: object): Deps[K] => value as unknown as Deps[K];

const gatewayWith = (policy: AppVersionPolicy) =>
  new ChatGateway(
    dep<0>({}),
    dep<1>({}),
    dep<2>({}),
    dep<3>(safetyEvents),
    dep<4>({}),
    dep<5>({}),
    dep<6>(sessionEvents),
    policy
  );

type Handshake = Parameters<ChatGateway['checkAppVersion']>[0];
const handshake = (auth?: Record<string, unknown>) => ({ handshake: { auth } }) as Handshake;
type ErrorWithData = Error & { data: { code: string; minVersion: string } };
const errorOf = (next: jest.Mock) => next.mock.calls[0][0] as ErrorWithData;

describe('ChatGateway forced update', () => {
  const policy = policyFor({
    MIN_SUPPORTED_APP_VERSION: '1.4.0',
    MIN_SUPPORTED_APP_VERSION_IOS: '1.6.0',
  });
  let gateway: ChatGateway;
  let next: jest.Mock;

  beforeEach(() => {
    gateway = gatewayWith(policy);
    next = jest.fn();
  });

  it('refuses a handshake below the minimum with the code and minVersion in the error data', () => {
    gateway.checkAppVersion(handshake({ appVersion: '1.3.0', appPlatform: 'android' }), next);
    expect(next).toHaveBeenCalledTimes(1);
    const error = errorOf(next);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('Please update BeSync to continue.');
    expect(error.data).toEqual({ code: 'APP_UPDATE_REQUIRED', minVersion: '1.4.0' });
  });

  it('uses the platform override', () => {
    gateway.checkAppVersion(handshake({ appVersion: '1.5.0', appPlatform: 'ios' }), next);
    expect(errorOf(next).data.minVersion).toBe('1.6.0');
  });

  it.each([
    ['equal', { appVersion: '1.4.0', appPlatform: 'android' }],
    ['above', { appVersion: '1.10.0', appPlatform: 'android' }],
    ['version missing', { appPlatform: 'android' }],
    ['unparseable', { appVersion: 'nope', appPlatform: 'android' }],
    ['no auth at all', undefined],
  ])('lets the handshake through (%s)', (_name, auth: Record<string, unknown> | undefined) => {
    gateway.checkAppVersion(handshake(auth), next);
    expect(next).toHaveBeenCalledWith();
  });

  it('lets everything through when enforcement is off', () => {
    gatewayWith(policyFor({})).checkAppVersion(handshake({ appVersion: '0.0.1' }), next);
    expect(next).toHaveBeenCalledWith();
  });

  it('afterInit registers the check as Socket.IO middleware', () => {
    const use = jest.fn();
    gateway.afterInit({ use } as unknown as Parameters<ChatGateway['afterInit']>[0]);
    expect(use).toHaveBeenCalledTimes(1);

    const middleware = use.mock.calls[0][0] as (socket: unknown, next: jest.Mock) => void;
    middleware(handshake({ appVersion: '1.0.0', appPlatform: 'android' }), next);
    expect(errorOf(next).data.code).toBe('APP_UPDATE_REQUIRED');
  });
});
