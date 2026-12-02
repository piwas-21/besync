/**
 * Profile details v1 DTOs (T-114): run through the SAME ValidationPipe settings as main.ts
 * (whitelist, forbidNonWhitelisted, transform, implicit conversion).
 */

import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateProfileDto } from './update-profile.dto';
import { SetSensitiveProfileFieldDto } from './sensitive-profile.dto';
import { PROFILE_LIMITS } from '../constants/profile-options';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

async function parse<T>(metatype: new () => T, body: unknown): Promise<T> {
  return pipe.transform(body, { type: 'body', metatype }) as Promise<T>;
}

async function messagesFor<T>(metatype: new () => T, body: unknown): Promise<string[]> {
  try {
    await parse(metatype, body);
    return [];
  } catch (error) {
    if (error instanceof BadRequestException) {
      const response = error.getResponse() as { message: string | string[] };
      return Array.isArray(response.message) ? response.message : [response.message];
    }
    throw error;
  }
}

describe('UpdateProfileDto - profile details (T-114)', () => {
  it('accepts an empty body and the existing fields (nothing is required)', async () => {
    expect(await messagesFor(UpdateProfileDto, {})).toEqual([]);
    expect(await messagesFor(UpdateProfileDto, { bio: 'Hi' })).toEqual([]);
  });

  it('accepts a full valid details body', async () => {
    const dto = await parse(UpdateProfileDto, {
      heightCm: 178,
      jobTitle: 'Product designer',
      homeCity: 'Utrecht',
      educationLevel: 'MASTERS',
      exercise: 'ACTIVE',
      drinking: 'SOCIALLY',
      smoking: 'NEVER',
      kidsHas: 'NONE',
      kidsWants: 'OPEN',
      starSign: 'LEO',
      languages: ['nl', 'en'],
      interests: ['hiking', 'cooking'],
      lookingFor: ['kindness', 'humour'],
    });
    expect(dto).toMatchObject({ heightCm: 178, starSign: 'LEO', languages: ['nl', 'en'] });
  });

  describe('religion and politics are not accepted on PATCH', () => {
    it.each(['religion', 'politics', 'religionVisible', 'politicsVisible'])(
      'rejects %s (forbidNonWhitelisted)',
      async (field) => {
        const messages = await messagesFor(UpdateProfileDto, { [field]: 'AGNOSTIC' });
        expect(messages.join(' ')).toContain(`property ${field} should not exist`);
      }
    );
  });

  describe('height', () => {
    it.each([100, 250, 180])('accepts %s', async (heightCm) => {
      expect(await messagesFor(UpdateProfileDto, { heightCm })).toEqual([]);
    });

    it.each([99, 251, 0, -1, 180.5, '180', 'tall', true])('rejects %p', async (heightCm) => {
      expect((await messagesFor(UpdateProfileDto, { heightCm })).length).toBeGreaterThan(0);
    });

    it('null clears it (passes validation and stays null)', async () => {
      const dto = await parse(UpdateProfileDto, { heightCm: null });
      expect(dto.heightCm).toBeNull();
    });
  });

  describe('text fields', () => {
    it('trims, strips control/bidi/zero-width characters and collapses whitespace', async () => {
      const dto = await parse(UpdateProfileDto, {
        jobTitle: '  Product \u202Edesigner\u200B \n at   Acme\u0000 ',
        homeCity: '\tDen   Haag ',
      });
      expect(dto.jobTitle).toBe('Product designer at Acme');
      expect(dto.homeCity).toBe('Den Haag');
    });

    it('turns an empty or whitespace-only value into null (clear)', async () => {
      const dto = await parse(UpdateProfileDto, { jobTitle: '   ', homeCity: '' });
      expect(dto.jobTitle).toBeNull();
      expect(dto.homeCity).toBeNull();
    });

    it('enforces the code-point limits (emoji count once)', async () => {
      const ok = await messagesFor(UpdateProfileDto, {
        jobTitle: '😀'.repeat(PROFILE_LIMITS.jobTitle),
        homeCity: 'a'.repeat(PROFILE_LIMITS.homeCity),
      });
      expect(ok).toEqual([]);

      const bad = await messagesFor(UpdateProfileDto, {
        jobTitle: 'a'.repeat(PROFILE_LIMITS.jobTitle + 1),
        homeCity: 'a'.repeat(PROFILE_LIMITS.homeCity + 1),
      });
      expect(bad.join(' ')).toContain('jobTitle');
      expect(bad.join(' ')).toContain('homeCity');
    });

    it('rejects non-string values instead of coercing them', async () => {
      expect((await messagesFor(UpdateProfileDto, { jobTitle: 123 })).length).toBeGreaterThan(0);
      expect((await messagesFor(UpdateProfileDto, { homeCity: { a: 1 } })).length).toBeGreaterThan(
        0
      );
    });
  });

  describe('enums', () => {
    it.each([
      ['educationLevel', 'PHD'],
      ['exercise', 'NEVER'],
      ['drinking', 'SOBER'],
      ['smoking', 'TRYING_TO_QUIT'],
      ['kidsHas', 'HAS_KIDS'],
      ['kidsWants', 'NOT_SURE'],
      ['starSign', 'PISCES'],
    ])('accepts %s=%s and null', async (field, value) => {
      expect(await messagesFor(UpdateProfileDto, { [field]: value })).toEqual([]);
      expect(await messagesFor(UpdateProfileDto, { [field]: null })).toEqual([]);
    });

    it.each([
      ['educationLevel', 'DOCTOR'],
      ['exercise', 'active'],
      ['drinking', 'ALWAYS'],
      ['smoking', ''],
      ['kidsHas', 'MAYBE'],
      ['kidsWants', 1],
      ['starSign', 'OPHIUCHUS'],
    ])('rejects %s=%p', async (field, value) => {
      expect((await messagesFor(UpdateProfileDto, { [field]: value })).length).toBeGreaterThan(0);
    });
  });

  describe('lists', () => {
    it('lowercases and trims languages before validating', async () => {
      const dto = await parse(UpdateProfileDto, { languages: [' NL ', 'En'] });
      expect(dto.languages).toEqual(['nl', 'en']);
    });

    it('rejects duplicates (also after lowercasing)', async () => {
      expect((await messagesFor(UpdateProfileDto, { languages: ['nl', 'NL'] })).length).toBe(1);
      expect(
        (await messagesFor(UpdateProfileDto, { interests: ['hiking', 'hiking'] })).length
      ).toBe(1);
    });

    it('enforces the maximum sizes (5 languages, 5 interests, 3 looking for)', async () => {
      expect(
        await messagesFor(UpdateProfileDto, { languages: ['nl', 'en', 'de', 'fr', 'es'] })
      ).toEqual([]);
      expect(
        (await messagesFor(UpdateProfileDto, { languages: ['nl', 'en', 'de', 'fr', 'es', 'it'] }))
          .length
      ).toBeGreaterThan(0);
      expect(
        await messagesFor(UpdateProfileDto, {
          interests: ['hiking', 'camping', 'cycling', 'beach', 'gardening'],
        })
      ).toEqual([]);
      expect(
        (
          await messagesFor(UpdateProfileDto, {
            interests: ['hiking', 'camping', 'cycling', 'beach', 'gardening', 'running'],
          })
        ).length
      ).toBeGreaterThan(0);
      expect(
        await messagesFor(UpdateProfileDto, { lookingFor: ['kindness', 'humour', 'honesty'] })
      ).toEqual([]);
      expect(
        (
          await messagesFor(UpdateProfileDto, {
            lookingFor: ['kindness', 'humour', 'honesty', 'calm'],
          })
        ).length
      ).toBeGreaterThan(0);
    });

    it('rejects keys that are not in the taxonomy', async () => {
      expect((await messagesFor(UpdateProfileDto, { interests: ['skydiving'] })).length).toBe(1);
      expect((await messagesFor(UpdateProfileDto, { lookingFor: ['rich'] })).length).toBe(1);
      expect((await messagesFor(UpdateProfileDto, { languages: ['xx'] })).length).toBe(1);
      // keys are lower_snake_case: no case folding for interests / lookingFor
      expect((await messagesFor(UpdateProfileDto, { interests: ['Hiking'] })).length).toBe(1);
    });

    it('rejects a non-array and non-string items', async () => {
      expect((await messagesFor(UpdateProfileDto, { interests: 'hiking' })).length).toBeGreaterThan(
        0
      );
      expect((await messagesFor(UpdateProfileDto, { interests: [1] })).length).toBeGreaterThan(0);
    });

    it('null and [] pass validation (both clear the list)', async () => {
      expect(await messagesFor(UpdateProfileDto, { interests: null, languages: [] })).toEqual([]);
    });
  });

  it('rejects unknown fields', async () => {
    expect((await messagesFor(UpdateProfileDto, { favouriteColour: 'blue' })).join(' ')).toContain(
      'favouriteColour'
    );
  });
});

describe('SetSensitiveProfileFieldDto (T-114)', () => {
  it('accepts consent:true with a value, visible optional', async () => {
    expect(await messagesFor(SetSensitiveProfileFieldDto, { consent: true, value: 'X' })).toEqual(
      []
    );
    expect(
      await messagesFor(SetSensitiveProfileFieldDto, { consent: true, value: 'X', visible: true })
    ).toEqual([]);
  });

  it.each([false, 'true', 1, 'yes', null, undefined, {}])(
    'rejects consent=%p (it must be literally true)',
    async (consent) => {
      const messages = await messagesFor(SetSensitiveProfileFieldDto, { consent, value: 'X' });
      expect(messages.join(' ')).toContain('consent');
    }
  );

  it('does not coerce visible (the string "false" must not become true)', async () => {
    expect(
      (
        await messagesFor(SetSensitiveProfileFieldDto, {
          consent: true,
          value: 'X',
          visible: 'false',
        })
      ).join(' ')
    ).toContain('visible');
  });

  it('accepts hiddenFields and the lifestyle "prefer not to say" on the update DTO (T-219)', async () => {
    expect(
      await messagesFor(UpdateProfileDto, { hiddenFields: ['heightCm', 'cannabis', 'religion'] })
    ).toEqual([]);
    expect(await messagesFor(UpdateProfileDto, { hiddenFields: [] })).toEqual([]);
    expect(
      await messagesFor(UpdateProfileDto, {
        drinking: 'PREFER_NOT_TO_SAY',
        smoking: 'PREFER_NOT_TO_SAY',
        cannabis: 'PREFER_NOT_TO_SAY',
      })
    ).toEqual([]);
  });

  it('refuses unknown hiddenFields keys, duplicates and a non-list (T-219)', async () => {
    const unknown = await messagesFor(UpdateProfileDto, { hiddenFields: ['email'] });
    expect(unknown.join(' ')).toContain('hiddenFields');
    const twice = await messagesFor(UpdateProfileDto, { hiddenFields: ['heightCm', 'heightCm'] });
    expect(twice.join(' ')).toContain('hiddenFields');
    const text = await messagesFor(UpdateProfileDto, { hiddenFields: 'heightCm' });
    expect(text.join(' ')).toContain('hiddenFields');
  });

  it('still refuses "prefer not to say" where it makes no sense (T-219)', async () => {
    const messages = await messagesFor(UpdateProfileDto, { kidsWants: 'PREFER_NOT_TO_SAY' });
    expect(messages.join(' ')).toContain('kidsWants');
  });

  it('requires a string value and refuses unknown fields', async () => {
    expect((await messagesFor(SetSensitiveProfileFieldDto, { consent: true })).join(' ')).toContain(
      'value'
    );
    expect(
      (await messagesFor(SetSensitiveProfileFieldDto, { consent: true, value: 1 })).join(' ')
    ).toContain('value');
    expect(
      (
        await messagesFor(SetSensitiveProfileFieldDto, { consent: true, value: 'X', extra: 1 })
      ).join(' ')
    ).toContain('extra');
  });
});
