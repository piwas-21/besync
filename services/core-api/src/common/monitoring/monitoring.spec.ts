import { HttpException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';
import { scrubEvent } from './scrub';
import { SentryExceptionFilter, shouldReportException } from './exception-filter';
import { initMonitoring, parseSampleRate, resolveRelease } from './init';

jest.mock('@sentry/node', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
}));

describe('scrubEvent', () => {
  const base = {
    user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4', username: 'x' },
    request: {
      url: 'https://api/x?token=abc&page=2',
      query_string: 'token=abc&page=2',
      headers: { Authorization: 'Bearer s', cookie: 'sid=1', 'set-cookie': 'a=b', accept: '*/*' },
      cookies: { sid: '1' },
      data: { password: 'p' },
    },
  } as unknown as ErrorEvent;

  it('removes auth headers, cookies, body and token params', () => {
    const out = scrubEvent(base);
    expect(out.request?.headers).toEqual({ accept: '*/*' });
    expect(out.request?.data).toBeUndefined();
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.query_string).toBe('token=%5BFiltered%5D&page=2');
    expect(out.request?.url).not.toContain('abc');
    expect(out.request?.url).toContain('page=2');
  });

  it('keeps only the user id and does not mutate input', () => {
    const out = scrubEvent(base);
    expect(out.user).toEqual({ id: 'u1' });
    expect(base.request?.headers).toHaveProperty('Authorization');
  });

  it('handles events without request or user', () => {
    expect(scrubEvent({} as ErrorEvent)).toEqual({});
  });
});

describe('exception filter', () => {
  it('skips 4xx and reports 5xx and unknown errors', () => {
    expect(shouldReportException(new NotFoundException())).toBe(false);
    expect(shouldReportException(new HttpException('x', 429))).toBe(false);
    expect(shouldReportException(new InternalServerErrorException())).toBe(true);
    expect(shouldReportException(new Error('boom'))).toBe(true);
  });

  it('captures 5xx, not 4xx, and still delegates to the default handler', () => {
    const adapter = { reply: jest.fn(), isHeadersSent: jest.fn().mockReturnValue(false) };
    const filter = new SentryExceptionFilter(adapter as never);
    const host = new ExecutionContextHost([{}, {}]);
    (Sentry.captureException as jest.Mock).mockClear();

    filter.catch(new NotFoundException(), host as never);
    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(adapter.reply).toHaveBeenCalledTimes(1);

    const err = new InternalServerErrorException();
    filter.catch(err, host as never);
    expect(Sentry.captureException).toHaveBeenCalledWith(err);
    expect(adapter.reply).toHaveBeenCalledTimes(2);
  });
});

describe('initMonitoring', () => {
  beforeEach(() => (Sentry.init as jest.Mock).mockClear());

  it('does nothing without a DSN', () => {
    expect(initMonitoring({} as NodeJS.ProcessEnv)).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('initialises privacy-safe when DSN is set', () => {
    const env = {
      SENTRY_DSN: 'https://k@o.ingest.de.sentry.io/1',
      NODE_ENV: 'production',
    } as NodeJS.ProcessEnv;
    expect(initMonitoring(env)).toBe(true);
    const opts = (Sentry.init as jest.Mock).mock.calls[0][0];
    expect(opts.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(opts.tracesSampleRate).toBe(0.1);
    expect(opts.environment).toBe('production');
    expect(typeof opts.beforeSend).toBe('function');
  });

  it('tags the release when the DSN is set', () => {
    initMonitoring({
      SENTRY_DSN: 'https://k@o.ingest.de.sentry.io/1',
      SENTRY_RELEASE: 'besync-core-api@9.9.9',
    } as NodeJS.ProcessEnv);
    expect((Sentry.init as jest.Mock).mock.calls[0][0].release).toBe('besync-core-api@9.9.9');
  });

  it('parses sample rate with fallback', () => {
    expect(parseSampleRate('0.5')).toBe(0.5);
    expect(parseSampleRate('abc')).toBe(0.1);
    expect(parseSampleRate('2')).toBe(0.1);
  });
});

describe('resolveRelease', () => {
  const env = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;

  it('prefers SENTRY_RELEASE', () => {
    expect(resolveRelease(env({ SENTRY_RELEASE: ' r1 ', GIT_SHA: 'abc123' }), () => '1.2.3')).toBe(
      'r1'
    );
  });

  it('falls back to GIT_SHA, then the package version', () => {
    expect(resolveRelease(env({ GIT_SHA: 'abc123' }), () => '1.2.3')).toBe(
      'besync-core-api@abc123'
    );
    expect(resolveRelease(env({ SENTRY_RELEASE: '  ' }), () => '1.2.3')).toBe(
      'besync-core-api@1.2.3'
    );
  });

  it('is undefined when nothing is known', () => {
    expect(resolveRelease(env({}), () => undefined)).toBeUndefined();
  });

  it('reads the real package.json version by default', () => {
    expect(resolveRelease(env({}))).toMatch(/^besync-core-api@[0-9]+[.][0-9]+[.][0-9]+/);
  });
});
