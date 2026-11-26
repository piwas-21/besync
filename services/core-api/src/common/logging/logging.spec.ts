import { Logger } from '@nestjs/common';
import { JsonLogger } from './json-logger';
import { nestLevelsFrom, resolveLogLevel, toPinoLevel } from './log-config';
import { PINO_REDACT_PATHS, redactValue } from './redact';
import { runWithRequestId } from './request-context';

function capture(level: Parameters<typeof nestLevelsFrom>[0] = 'debug') {
  const lines: string[] = [];
  const logger = new JsonLogger(nestLevelsFrom(level), (line) => lines.push(line));
  return { lines, logger };
}

describe('resolveLogLevel', () => {
  it('defaults to info in production and debug in development', () => {
    expect(resolveLogLevel(undefined, true)).toBe('info');
    expect(resolveLogLevel('', false)).toBe('debug');
  });
  it('honours a valid value and ignores an invalid one', () => {
    expect(resolveLogLevel('WARN', true)).toBe('warn');
    expect(resolveLogLevel('loud', true)).toBe('info');
  });
  it('maps levels', () => {
    expect(nestLevelsFrom('warn')).toEqual(['warn', 'error', 'fatal']);
    expect(nestLevelsFrom('info')).toContain('log');
    expect(toPinoLevel('verbose')).toBe('trace');
  });
});

describe('JsonLogger', () => {
  it('emits one JSON line with level, time, context, msg', () => {
    const { lines, logger } = capture();
    logger.log('started', 'Bootstrap');
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0] ?? '{}');
    expect(entry).toMatchObject({ level: 'info', context: 'Bootstrap', msg: 'started' });
    expect(new Date(entry.time).toString()).not.toBe('Invalid Date');
  });

  it('adds reqId inside a request context', () => {
    const { lines, logger } = capture();
    runWithRequestId('req-42', () => logger.warn('slow', 'Ctx'));
    expect(JSON.parse(lines[0] ?? '{}').reqId).toBe('req-42');
  });

  it('filters below the configured level', () => {
    const { lines, logger } = capture('warn');
    logger.debug('d');
    logger.log('i');
    logger.error('e');
    expect(lines).toHaveLength(1);
  });

  it('keeps the stack of error calls', () => {
    const { lines, logger } = capture();
    logger.error('boom', 'stack-line', 'Ctx');
    expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({
      level: 'error',
      context: 'Ctx',
      stack: 'stack-line',
    });
  });

  it('does not emit an email or Authorization value in message or data', () => {
    const { lines, logger } = capture();
    logger.log('login failed for jane.doe@example.com with Bearer abc.def.ghi', 'Auth');
    logger.log('request', {
      headers: { authorization: 'Bearer secret-token', cookie: 'sid=1' },
      email: 'a@b.io',
    });
    const output = lines.join('\n');
    expect(output).not.toContain('jane.doe@example.com');
    expect(output).not.toContain('secret-token');
    expect(output).not.toContain('abc.def.ghi');
    expect(output).not.toContain('sid=1');
    expect(output).not.toContain('a@b.io');
    expect(output).toContain('[Redacted]');
  });

  it('keeps stack and code of an Error message and of an Error param', () => {
    const { lines, logger } = capture();
    const err = Object.assign(new Error('db down for a@b.io'), { code: 'P2002' });
    logger.error(err, 'Filter');
    logger.error('failed', err, 'Svc');
    const first = JSON.parse(lines[0] ?? '{}');
    expect(first).toMatchObject({
      code: 'P2002',
      context: 'Filter',
      msg: 'db down for [Redacted]',
    });
    expect(first.stack).toContain('Error:');
    expect(first.stack).not.toContain('a@b.io');
    const second = JSON.parse(lines[1] ?? '{}');
    expect(second.context).toBe('Svc');
    expect(second.data.stack).toContain('Error:');
    expect(second.data.code).toBe('P2002');
  });

  it('treats a lone stack string as stack, not context', () => {
    const { lines, logger } = capture();
    logger.error('boom', 'Error: x\n    at foo (file.ts:1:1)');
    const entry = JSON.parse(lines[0] ?? '{}');
    expect(entry.context).toBeUndefined();
    expect(entry.stack).toContain('at foo');
  });

  it('masks phone numbers but keeps non-secret codes', () => {
    const { lines, logger } = capture();
    logger.log('verify +31612345678 now', 'Phone');
    logger.log('x', { code: 'P2002', otp: '123456' });
    const output = lines.join('\n');
    expect(output).not.toContain('+31612345678');
    expect(output).not.toContain('123456');
    expect(output).toContain('P2002');
  });

  it('works through the Nest Logger facade', () => {
    const { lines, logger } = capture();
    Logger.overrideLogger(logger);
    try {
      new Logger('Facade').log('hello user@example.com');
    } finally {
      Logger.overrideLogger(false);
    }
    const entry = JSON.parse(lines[0] ?? '{}');
    expect(entry.context).toBe('Facade');
    expect(entry.msg).toBe('hello [Redacted]');
  });
});

describe('redactValue', () => {
  it('redacts sensitive keys, bodies and JWTs without mutating the input', () => {
    const input = {
      password: 'x',
      body: { a: 1 },
      nested: { phone: '+31600000000', ok: 'jwt eyJhbGciOi.eyJzdWIiOi.sig' },
    };
    const out = redactValue(input) as Record<string, any>;
    expect(out.password).toBe('[Redacted]');
    expect(out.body).toBe('[Redacted]');
    expect(out.nested.phone).toBe('[Redacted]');
    expect(out.nested.ok).not.toContain('eyJhbGciOi');
    expect(input.password).toBe('x');
  });

  it('exposes pino paths for auth and cookie headers', () => {
    expect(PINO_REDACT_PATHS).toEqual(
      expect.arrayContaining(['req.headers.authorization', 'req.headers.cookie'])
    );
  });
});
