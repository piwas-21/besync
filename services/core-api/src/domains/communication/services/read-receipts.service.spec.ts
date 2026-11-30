/**
 * ReadReceiptsService - Unit Tests (T-121 D4)
 */

import { NotFoundException } from '@nestjs/common';
import { ReadReceiptsService } from './read-receipts.service';

function setup() {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  return { service: new ReadReceiptsService(prisma as never), prisma };
}

describe('ReadReceiptsService', () => {
  it('getSettings returns the stored value (default on)', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ readReceipts: true });
    await expect(service.getSettings('u1')).resolves.toEqual({ readReceipts: true });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: { readReceipts: true },
    });
  });

  it('getSettings answers 404 for an unknown user', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getSettings('u1')).rejects.toThrow(NotFoundException);
  });

  it('updateSettings stores the value and returns the same shape', async () => {
    const { service, prisma } = setup();
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.updateSettings('u1', false)).resolves.toEqual({ readReceipts: false });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { readReceipts: false },
    });
  });

  it('updateSettings answers 404 when no user was updated', async () => {
    const { service, prisma } = setup();
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.updateSettings('u1', true)).rejects.toThrow(NotFoundException);
  });

  it('bothOn is true when nobody has receipts off', async () => {
    const { service } = setup();
    await expect(service.bothOn('a', 'b')).resolves.toBe(true);
  });

  it('bothOn is false when either person has receipts off', async () => {
    const { service, prisma } = setup();
    prisma.user.findMany.mockResolvedValue([{ id: 'b' }]);
    await expect(service.bothOn('a', 'b')).resolves.toBe(false);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b'] }, readReceipts: false },
      select: { id: true },
    });
  });

  it('usersWithReceiptsOff skips the query for an empty list', async () => {
    const { service, prisma } = setup();
    await expect(service.usersWithReceiptsOff([])).resolves.toEqual(new Set());
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
