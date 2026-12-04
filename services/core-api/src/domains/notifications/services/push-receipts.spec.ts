import { RECEIPT_MAX_AGE_MS } from './notification-push.types';
import {
  buildPushMessages,
  classifyReceiptMembers,
  describeError,
  hashToken,
  parseReceiptEntry,
  readTickets,
} from './push-receipts';

const entry = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ id: 'r1', u: 'u1', h: 'h1', at: 1000, ...over });

describe('describeError', () => {
  it('uses the message of an Error', () => {
    expect(describeError(new Error('boom'))).toBe('boom');
  });

  it('stringifies anything else', () => {
    expect(describeError('plain')).toBe('plain');
    expect(describeError(42)).toBe('42');
    expect(describeError(undefined)).toBe('undefined');
  });
});

describe('hashToken', () => {
  it('is a stable 32 char hex id that does not contain the token', () => {
    const hash = hashToken('ExponentPushToken[abc]');
    expect(hash).toMatch(/^[0-9a-f]{32}$/);
    expect(hash).toBe(hashToken('ExponentPushToken[abc]'));
    expect(hash).not.toContain('abc');
  });
});

describe('parseReceiptEntry', () => {
  it('parses a complete entry', () => {
    expect(parseReceiptEntry(entry())).toEqual({ id: 'r1', u: 'u1', h: 'h1', at: 1000 });
  });

  it.each([['not json'], [entry({ at: '1' })], [entry({ id: 1 })], [entry({ u: null })]])(
    'drops malformed member %s',
    (member) => {
      expect(parseReceiptEntry(member)).toBeNull();
    }
  );
});

describe('classifyReceiptMembers', () => {
  it('finishes malformed and expired members, keeps the rest open', () => {
    const fresh = entry({ at: 5000 });
    const old = entry({ id: 'r2', at: 1000 });
    const now = 1000 + RECEIPT_MAX_AGE_MS + 1;
    const result = classifyReceiptMembers(['junk', old, fresh], now);
    expect(result.finished).toEqual(['junk', old]);
    expect(result.open).toEqual([{ member: fresh, id: 'r1', userId: 'u1', hash: 'h1' }]);
  });
});

describe('buildPushMessages', () => {
  it('builds one high priority message per token', () => {
    const messages = buildPushMessages(['t1', 't2'], { title: 'T', body: 'B', data: { a: 1 } });
    expect(messages).toHaveLength(2);
    expect(messages[1]).toMatchObject({
      to: 't2',
      title: 'T',
      body: 'B',
      data: { a: 1 },
      sound: 'default',
      priority: 'high',
      ttl: 24 * 60 * 60,
      channelId: 'default',
    });
  });
});

describe('readTickets', () => {
  it('sorts tickets into receipts, dead tokens and error texts', () => {
    const receipts = new Map<string, string>();
    const dead: string[] = [];
    const errors = readTickets(
      [{ to: 't1' }, { to: 't2' }, { to: 't3' }, { to: ['x'] }],
      [
        { status: 'ok', id: 'r1' },
        { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', message: 'slow', details: { error: 'MessageRateExceeded' } },
        { status: 'ok', id: 'r4' },
      ],
      receipts,
      dead
    );
    expect([...receipts]).toEqual([['r1', 't1']]);
    expect(dead).toEqual(['t2']);
    expect(errors).toEqual(['MessageRateExceeded']);
  });

  it('falls back to the ticket message when there is no error detail', () => {
    const errors = readTickets(
      [{ to: 't1' }],
      [{ status: 'error', message: 'boom' }],
      new Map(),
      []
    );
    expect(errors).toEqual(['boom']);
  });
});
