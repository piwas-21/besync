/**
 * Discovery DTO validation
 */

import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { LikeProfileDto } from './discovery.dto';

describe('LikeProfileDto', () => {
  const errorsFor = (data: Record<string, unknown>) =>
    validate(plainToInstance(LikeProfileDto, data));

  it('accepts a UUID', async () => {
    expect(await errorsFor({ toUserId: '550e8400-e29b-41d4-a716-446655440000' })).toHaveLength(0);
  });

  it('lowercases an uppercase UUID (same user in Postgres)', async () => {
    const dto = plainToInstance(LikeProfileDto, {
      toUserId: '550E8400-E29B-41D4-A716-446655440000',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.toUserId).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it.each(['user-123', '123', 'not-a-uuid', '550e8400-e29b-41d4-a716', ''])(
    'rejects %j (toUserId must be a UUID)',
    async (toUserId) => {
      const errors = await errorsFor({ toUserId });

      expect(errors).toHaveLength(1);
      expect(errors[0]?.property).toBe('toUserId');
      expect(errors[0]?.constraints).toHaveProperty('isUuid');
    },
  );

  it('rejects a missing toUserId', async () => {
    expect((await errorsFor({})).length).toBeGreaterThan(0);
  });
});
