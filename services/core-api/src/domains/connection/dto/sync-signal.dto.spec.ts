/**
 * Sync Signal DTO validation
 */

import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SendSignalDto } from './sync-signal.dto';

const UUID = '550e8400-e29b-41d4-a716-446655440000';

describe('SendSignalDto', () => {
  const build = (data: Record<string, unknown>) => plainToInstance(SendSignalDto, data);
  const errorsFor = (data: Record<string, unknown>) => validate(build(data));

  it('accepts a UUID and a 10-500 character message', async () => {
    expect(await errorsFor({ toUserId: UUID, message: 'I love your hiking photos!' })).toHaveLength(
      0
    );
    expect(await errorsFor({ toUserId: UUID, message: 'x'.repeat(10) })).toHaveLength(0);
    expect(await errorsFor({ toUserId: UUID, message: 'x'.repeat(500) })).toHaveLength(0);
  });

  it('trims the message before validating and storing it', async () => {
    const dto = build({ toUserId: UUID, message: '   I love your hiking photos!   ' });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.message).toBe('I love your hiking photos!');
  });

  it('rejects a message over 500 characters', async () => {
    const errors = await errorsFor({ toUserId: UUID, message: 'x'.repeat(501) });

    expect(errors).toHaveLength(1);
    expect(errors[0]?.property).toBe('message');
    expect(errors[0]?.constraints).toHaveProperty('maxLength');
  });

  it('does not let padding whitespace push a long message under the limit check', async () => {
    // 495 real chars + padding: valid once trimmed
    expect(
      await errorsFor({ toUserId: UUID, message: ` ${'x'.repeat(495)} `.padEnd(600, ' ') })
    ).toHaveLength(0);
  });

  it.each(['', '     ', '\n\t  \n'])('rejects empty-after-trim message %j', async (message) => {
    const errors = await errorsFor({ toUserId: UUID, message });

    expect(errors).toHaveLength(1);
    expect(errors[0]?.property).toBe('message');
    expect(errors[0]?.constraints).toHaveProperty('isNotEmpty');
  });

  it('rejects a message shorter than 10 characters once trimmed', async () => {
    const errors = await errorsFor({ toUserId: UUID, message: '   Hi there   ' });

    expect(errors).toHaveLength(1);
    expect(errors[0]?.constraints).toHaveProperty('minLength');
  });

  it('rejects a missing or non-string message', async () => {
    expect((await errorsFor({ toUserId: UUID })).length).toBeGreaterThan(0);
    expect((await errorsFor({ toUserId: UUID, message: 12345678901 })).length).toBeGreaterThan(0);
  });

  it('lowercases an uppercase UUID target (same user in Postgres)', async () => {
    const dto = build({ toUserId: UUID.toUpperCase(), message: 'I love your hiking photos!' });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.toUserId).toBe(UUID);
  });

  it('rejects a non-UUID target', async () => {
    const errors = await errorsFor({ toUserId: 'user-123', message: 'I love your hiking photos!' });

    expect(errors[0]?.property).toBe('toUserId');
    expect(errors[0]?.constraints).toHaveProperty('isUuid');
  });

  describe('item reference (T-214)', () => {
    const ITEM = '550e8400-e29b-41d4-a716-446655440001';
    const base = { toUserId: UUID, message: 'I love your hiking photos!' };

    it('accepts a photo or prompt with its id, lowercased', async () => {
      const photo = build({ ...base, targetType: 'photo', targetId: ITEM.toUpperCase() });
      expect(await validate(photo)).toHaveLength(0);
      expect(photo.targetId).toBe(ITEM);
      expect(await errorsFor({ ...base, targetType: 'prompt', targetId: ITEM })).toHaveLength(0);
    });

    it('stays optional', async () => {
      expect(await errorsFor(base)).toHaveLength(0);
    });

    it('needs both fields together', async () => {
      expect((await errorsFor({ ...base, targetType: 'photo' })).length).toBeGreaterThan(0);
      expect((await errorsFor({ ...base, targetId: ITEM })).length).toBeGreaterThan(0);
    });

    it('rejects voice, unknown types and non-UUID ids', async () => {
      expect(
        (await errorsFor({ ...base, targetType: 'voice', targetId: ITEM })).length
      ).toBeGreaterThan(0);
      expect(
        (await errorsFor({ ...base, targetType: 'photo', targetId: 'nope' })).length
      ).toBeGreaterThan(0);
    });
  });
});
