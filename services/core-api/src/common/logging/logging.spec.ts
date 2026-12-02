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

  describe('phone numbers in free text', () => {
    it.each([
      '+31612345678',
      '+31 6 1234 5678',
      '+31-6-12345678',
      '+44 (0)20 7946 0958',
      '06 12345678',
      '06-12345678',
      '0612345678',
      '06.12.34.56.78',
      '0031612345678',
      '06-12-3456-78',
      '06-12-3456 7890',
      '+0612345678',
      '06 12345678',
      '06/12345678',
      '06 - 12 34 56 78',
    ])('masks %s', (phone) => {
      expect(redactValue(`call ${phone} now`)).toBe('call [Redacted] now');
      expect(redactValue(`call ${phone}`)).toBe('call [Redacted]');
    });

    it.each([
      'ts 1700000000000',
      'ts 1700000000',
      'at 2026-11-26T10:20:30.123Z',
      'at 2026-01-05 09:00:00',
      'id 550e8400-e29b-41d4-a716-446655440000',
      'id 0123-4567-89ab-cdef',
      'user 12345678',
      'port 55432 db 0',
      'v0.0.1 and 0.123456789',
      'ip 192.168.0.1',
      'host 127.0.0.1:5432 and localhost:3000',
      'at 08:30:00 on 05-01-2026 08:30',
      'on 01.02.2026 10:30',
      'id 01234567-8901-4abc-8def-0123456789ab',
      'ip 10.0.0.1:8080',
      'count 1234567890123456',
      'id 550E8400-E29B-41D4-A716-446655440000',
      'id 0123abcd-0123-4567-8901-0123456789AB',
      'id 01234567-8901-4ABC-8DEF-0123456789AB',
      'at 05-01-2026 and 05.01.2026 08:30:15',
      'price 0.99 and 0,99',
      'sha 0123456789abcdef0123456789abcdef01234567',
    ])('leaves %s alone', (text) => {
      expect(redactValue(text)).toBe(text);
    });

    it.each([
      ['phone:0612345678', 'phone:[Redacted]'],
      ['tel:0612345678', 'tel:[Redacted]'],
      ['GET /users/0612345678', 'GET /users/[Redacted]'],
      ['"phone":"06 12345678"', '"phone":"[Redacted]"'],
    ])('masks a number after a colon or slash: %s', (text, expected) => {
      expect(redactValue(text)).toBe(expected);
    });

    it('stays linear on long digit and separator runs (no ReDoS)', () => {
      const hostile = '0' + '1 '.repeat(50_000) + 'x';
      const started = Date.now();
      redactValue(hostile);
      expect(Date.now() - started).toBeLessThan(1000);
    });

    it.each([
      ['0611111111,0612345678', '[Redacted],[Redacted]'],
      ['[0611111111,0612345678]', '[[Redacted],[Redacted]]'],
      ['+31611111111,0612345678', '[Redacted],[Redacted]'],
    ])('masks every number in a comma list: %s', (text, expected) => {
      expect(redactValue(text)).toBe(expected);
    });

    it('masks both numbers of a dashed pair and a number after a prefix', () => {
      expect(redactValue('0612345678-0612345678')).toBe('[Redacted]-[Redacted]');
      expect(redactValue('Tel.0612345678')).toBe('Tel.[Redacted]');
      expect(redactValue('user-0612345678')).toBe('user-[Redacted]');
      expect(redactValue('x +0612345678')).toBe('x [Redacted]');
    });

    it.each([
      ['01/02/2026 10:00', '01/02/2026 10:00'],
      ['at 01/02/2026', 'at 01/02/2026'],
      ['01-02-2026/03-04-2026', '01-02-2026/03-04-2026'],
      ['01/02/2026 - 03/04/2026', '01/02/2026 - 03/04/2026'],
      ['01.02.2026 10:00:05.123', '01.02.2026 10:00:05.123'],
      ['01/02/2026-03/04/2026', '01/02/2026-03/04/2026'],
      ['01.02.2026-03.04.2026', '01.02.2026-03.04.2026'],
      ['1.0123456789', '1.0123456789'],
      ['x=-1.0123456789', 'x=-1.0123456789'],
      ['1.2.3', '1.2.3'],
    ])('keeps dates and date ranges readable: %s', (text, expected) => {
      expect(redactValue(text)).toBe(expected);
    });

    it.each([
      ['06/12345678', '[Redacted]'],
      ['06-12-3456-78', '[Redacted]'],
      ['0611111111,0612345678', '[Redacted],[Redacted]'],
      ['06 - 12 34 56 78', '[Redacted]'],
      ['0612345601-0612345678', '[Redacted]-[Redacted]'],
      ['v1.05-0612345678', 'v1.05-[Redacted]'],
      ['1.05/0612345678', '1.05/[Redacted]'],
      ['2.06-0612345678', '2.06-[Redacted]'],
      ['at 10.05-0612345678', 'at 10.05-[Redacted]'],
      ['01-02-2026 06-12345678', '01-02-2026 [Redacted]'],
      ['01/06/2026 06 12345678', '01/06/2026 [Redacted]'],
      ['12.03.0612345678', '12.03.[Redacted]'],
      ['01-02-2026.0612345678', '01-02-2026.[Redacted]'],
      ['01.02.2026.0612345678', '01.02.2026.[Redacted]'],
      ['ref 12.03.0612345678 end', 'ref 12.03.[Redacted] end'],
      ['1.2.3.0612345678', '1.2.3.[Redacted]'],
    ])('still masks phone numbers next to date-like shapes: %s', (text, expected) => {
      expect(redactValue(text)).toBe(expected);
    });

    it('stays linear on hostile date-shaped and dashed runs', () => {
      const started = Date.now();
      redactValue('06-12-3456 '.repeat(10_000));
      redactValue('0'.repeat(100_000));
      redactValue('06-'.repeat(33_000) + 'x');
      expect(Date.now() - started).toBeLessThan(2000);
    });

    it('stays linear on hostile 200k inputs with dotted and dashed number runs', () => {
      const started = Date.now();
      redactValue('12.03.'.repeat(33_000) + 'x');
      redactValue('01-02-2026.'.repeat(18_000) + 'x');
      redactValue('01/02/2026-'.repeat(18_000) + 'x');
      redactValue('1.'.repeat(100_000) + '0');
      expect(Date.now() - started).toBeLessThan(2000);
    });

    it('does not swallow neighbouring numbers', () => {
      expect(redactValue('06 12345678 1700000000000')).toBe('[Redacted] 1700000000000');
    });
  });

  it('exposes pino paths for auth and cookie headers', () => {
    expect(PINO_REDACT_PATHS).toEqual(
      expect.arrayContaining(['req.headers.authorization', 'req.headers.cookie'])
    );
  });
});
