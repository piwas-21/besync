import { ConflictException, HttpException } from '@nestjs/common';
import { createSignalInTransaction, validateSignalMessage } from './sync-signal-send';

function makeTx(opts: { sent: number; existing?: boolean; received?: number }) {
  const count = jest
    .fn()
    .mockResolvedValueOnce(opts.sent)
    .mockResolvedValueOnce(opts.received ?? 0);
  const findFirst = jest.fn().mockResolvedValue(opts.existing ? { id: 'x' } : null);
  const create = jest.fn().mockResolvedValue({ id: 'sig-1' });
  return { tx: { syncSignal: { count, findFirst, create } } as never, create };
}

const base = {
  senderId: 's',
  receiverId: 'r',
  message: 'hello there, nice to meet you',
  dayStart: new Date(0),
  dailyLimit: 1,
};

describe('validateSignalMessage', () => {
  it('trims a valid message', () => {
    expect(validateSignalMessage('  I loved your hiking photos  ')).toBe(
      'I loved your hiking photos'
    );
  });

  it('rejects empty, too short and too long messages', () => {
    expect(() => validateSignalMessage('   ')).toThrow('Sync Signal message is required');
    expect(() => validateSignalMessage('short')).toThrow('Message must be at least');
    expect(() => validateSignalMessage('x'.repeat(501))).toThrow('Message must be at most');
  });
});

describe('createSignalInTransaction', () => {
  it('creates the signal and reports the counts read before it', async () => {
    const { tx, create } = makeTx({ sent: 0, received: 2 });
    const outcome = await createSignalInTransaction(tx, {
      ...base,
      target: { type: 'photo', id: 'p1' },
    });
    expect(outcome).toEqual({ signalId: 'sig-1', todaySentCount: 0, receivedLast24h: 2 });
    expect(create.mock.calls[0][0].data).toMatchObject({
      fromUserId: 's',
      toUserId: 'r',
      targetType: 'photo',
      targetId: 'p1',
    });
  });

  it('429 when the daily limit is reached', async () => {
    const { tx } = makeTx({ sent: 1 });
    await expect(createSignalInTransaction(tx, base)).rejects.toBeInstanceOf(HttpException);
  });

  it('409 when a signal to this user was already sent', async () => {
    const { tx, create } = makeTx({ sent: 0, existing: true });
    await expect(createSignalInTransaction(tx, base)).rejects.toBeInstanceOf(ConflictException);
    expect(create).not.toHaveBeenCalled();
  });
});
