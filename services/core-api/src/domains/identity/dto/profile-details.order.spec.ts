/**
 * Pins the field order of ProfileDetailsDto (T-253). The fields live on a chain of parent
 * classes to keep each file short; class-validator reports a class's own constraints before
 * the inherited ones, so the 400 messages keep the original order only while the leaf class
 * declares no fields of its own.
 */
import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { getMetadataStorage } from 'class-validator';
import { ProfileDetailsDto } from './profile-details.dto';
import { UpdateProfileDto } from './update-profile.dto';

const FIELD_ORDER = [
  'heightCm',
  'jobTitle',
  'homeCity',
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
  'languages',
  'interests',
  'lookingFor',
  'favoriteInterest',
  'values',
  'causes',
  'hiddenFields',
];

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

async function messagesFor(metatype: new () => unknown, body: unknown): Promise<string[]> {
  try {
    await pipe.transform(body, { type: 'body', metatype });
    return [];
  } catch (error) {
    if (error instanceof BadRequestException) {
      const response = error.getResponse() as { message: string | string[] };
      return Array.isArray(response.message) ? response.message : [response.message];
    }
    throw error;
  }
}

describe('ProfileDetailsDto field order (T-253)', () => {
  it('validates the fields in their declared order', () => {
    const metadata = getMetadataStorage().getTargetValidationMetadatas(
      ProfileDetailsDto,
      '',
      true,
      false
    );
    const order = [...new Set(metadata.map((entry) => entry.propertyName))];
    expect(order).toEqual(FIELD_ORDER);
  });

  it.each([ProfileDetailsDto, UpdateProfileDto])(
    'lists a basics error before a values error (%p)',
    async (metatype) => {
      const messages = await messagesFor(metatype, {
        heightCm: 300,
        values: ['kindness', 'kindness'],
      });
      const heightIndex = messages.findIndex((message) => message.startsWith('heightCm'));
      const valuesIndex = messages.findIndex((message) => message.includes("values's"));
      expect(heightIndex).toBeGreaterThanOrEqual(0);
      expect(valuesIndex).toBeGreaterThan(heightIndex);
    }
  );
});
