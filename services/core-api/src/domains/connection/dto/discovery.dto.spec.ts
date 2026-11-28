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
    }
  );

  describe('content-level like (T-070)', () => {
    const base = { toUserId: '550e8400-e29b-41d4-a716-446655440000' };
    const photoId = '660e8400-e29b-41d4-a716-446655440000';
    const props = async (data: Record<string, unknown>) =>
      (await errorsFor({ ...base, ...data })).map((e) => e.property);

    it('accepts a target with a note and a private note', async () => {
      expect(
        await errorsFor({
          ...base,
          targetType: 'photo',
          targetId: photoId,
          note: 'Great trail',
          privateNote: 'ask about Lisbon',
        })
      ).toHaveLength(0);
    });

    it('accepts voice without a targetId', async () => {
      expect(await errorsFor({ ...base, targetType: 'voice' })).toHaveLength(0);
    });

    it('rejects an unknown targetType', async () => {
      expect(await props({ targetType: 'video', targetId: photoId })).toContain('targetType');
    });

    it('rejects a targetId without a targetType', async () => {
      expect(await props({ targetId: photoId })).toContain('targetType');
    });

    it('rejects a targetId that is not a UUID', async () => {
      expect(await props({ targetType: 'photo', targetId: 'nope' })).toContain('targetId');
    });

    it.each(['note', 'privateNote'])('rejects a %s over 300 characters', async (field) => {
      expect(await props({ [field]: 'x'.repeat(301) })).toContain(field);
    });

    it.each(['note', 'privateNote'])('accepts a %s of exactly 300 characters', async (field) => {
      expect(await props({ [field]: 'x'.repeat(300) })).toHaveLength(0);
    });

    it.each(['note', 'privateNote'])('treats a blank %s as absent', async (field) => {
      const dto = plainToInstance(LikeProfileDto, { ...base, [field]: ' \u200B\u0000  ' });
      expect(await validate(dto)).toHaveLength(0);
      expect(dto[field as 'note']).toBeUndefined();
    });

    it('counts code points, not UTF-16 units (emoji and variation selectors)', async () => {
      const heart = '\u2764\uFE0F'; // 2 code points, 2 units
      const emoji = '\u{1F600}'; // 1 code point, 2 units
      expect(await props({ note: emoji.repeat(300) })).toHaveLength(0);
      expect(await props({ note: emoji.repeat(301) })).toContain('note');
      expect(await props({ privateNote: heart.repeat(150) })).toHaveLength(0);
      expect(await props({ privateNote: heart.repeat(151) })).toContain('privateNote');
    });

    it('strips bidi, zero-width and control characters; U+2028/2029 become newlines', () => {
      const dto = plainToInstance(LikeProfileDto, {
        ...base,
        note: 'a\u202Eb\u200Bc\u2060d\uFEFFe\u2066f\u2069g\u0085h\ri\tj\u2028k\u2029l\nm',
      });
      expect(dto.note).toBe('abcdefghi\tj\nk\nl\nm');
    });

    it('trims and strips control characters', () => {
      const dto = plainToInstance(LikeProfileDto, { ...base, note: '  hi\u0000 there\u0007 ' });
      expect(dto.note).toBe('hi there');
    });
  });

  it('rejects a missing toUserId', async () => {
    expect((await errorsFor({})).length).toBeGreaterThan(0);
  });
});
