import { ConflictException } from '@nestjs/common';
import {
  CHAT_YOUR_TURN_CAP,
  YOUR_TURN_LIMIT,
  YourTurnService,
  isYourTurn,
} from './your-turn.service';

function build(count: number) {
  const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ count }]) };
  return { service: new YourTurnService(prisma as never), prisma };
}

describe('isYourTurn', () => {
  it("is nobody's turn without messages", () => {
    expect(isYourTurn(undefined, 'me')).toBe(false);
    expect(isYourTurn(null, 'me')).toBe(false);
  });
  it('is not my turn when I sent the last message', () => {
    expect(isYourTurn('me', 'me')).toBe(false);
  });
  it('is my turn when the other user sent the last message', () => {
    expect(isYourTurn('other', 'me')).toBe(true);
  });
});

describe('YourTurnService', () => {
  it('the cap is 6', () => {
    expect(CHAT_YOUR_TURN_CAP).toBe(6);
  });

  it('counts through one query (ACTIVE match, active accounts, no block, last sender other)', async () => {
    const { service, prisma } = build(3);
    await expect(service.countYourTurn('me')).resolves.toBe(3);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const sql = (prisma.$queryRaw.mock.calls[0]![0] as string[]).join('?');
    expect(sql).toContain(`'ACTIVE'`);
    expect(sql).toContain('"blocks"');
    expect(sql).toContain('<>');
  });

  it('treats an empty result as 0', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([]) };
    await expect(new YourTurnService(prisma as never).countYourTurn('me')).resolves.toBe(0);
  });

  it('getStatus returns count and cap', async () => {
    const { service } = build(2);
    await expect(service.getStatus('me')).resolves.toEqual({ yourTurnCount: 2, yourTurnCap: 6 });
  });

  it('does not refuse at 5', async () => {
    const { service } = build(5);
    await expect(service.assertBelowCap('me')).resolves.toBeUndefined();
  });

  it.each([6, 9])('refuses at %i with 409 YOUR_TURN_LIMIT and the counts', async (count) => {
    const { service } = build(count);
    const error = await service.assertBelowCap('me').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: YOUR_TURN_LIMIT,
      yourTurnCount: count,
      cap: 6,
    });
  });
});
