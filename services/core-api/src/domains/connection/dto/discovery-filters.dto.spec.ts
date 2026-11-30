/**
 * Discover filter query DTO (T-118): what the ValidationPipe accepts and rejects (400).
 */

import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { DiscoveryFeedQueryDto } from './discovery-filters.dto';

const parse = (query: Record<string, unknown>) =>
  plainToInstance(DiscoveryFeedQueryDto, query, { enableImplicitConversion: true });
const errorsFor = async (query: Record<string, unknown>) =>
  (await validate(parse(query), { whitelist: true, forbidNonWhitelisted: true })).map(
    (e) => e.property
  );

describe('DiscoveryFeedQueryDto', () => {
  it('accepts no filters at all', async () => {
    expect(await errorsFor({})).toEqual([]);
  });

  it('parses every filter from query strings', async () => {
    const query = {
      minAge: '25',
      maxAge: '40',
      maxDistanceKm: '30',
      intentions: 'LONG_TERM, LONG_TERM_PARTNER',
      languages: 'nl,en',
      familyPlans: 'WANTS,OPEN',
      smoking: 'NEVER',
    };
    expect(await errorsFor(query)).toEqual([]);
    expect(parse(query)).toMatchObject({
      minAge: 25,
      maxAge: 40,
      maxDistanceKm: 30,
      intentions: ['LONG_TERM', 'LONG_TERM_PARTNER'],
      languages: ['nl', 'en'],
      familyPlans: ['WANTS', 'OPEN'],
      smoking: ['NEVER'],
    });
  });

  it('accepts a repeated list param', async () => {
    expect(parse({ languages: ['nl', 'en,de'] }).languages).toEqual(['nl', 'en', 'de']);
  });

  it('accepts the age and distance bounds', async () => {
    expect(await errorsFor({ minAge: '18', maxAge: '100', maxDistanceKm: '1' })).toEqual([]);
    expect(await errorsFor({ maxDistanceKm: '100' })).toEqual([]);
    expect(await errorsFor({ minAge: '40', maxAge: '40' })).toEqual([]);
  });

  it.each([
    ['minAge below 18', { minAge: '17' }, 'minAge'],
    ['minAge above 100', { minAge: '101' }, 'minAge'],
    ['maxAge below 18', { maxAge: '10' }, 'maxAge'],
    ['minAge not a number', { minAge: 'abc' }, 'minAge'],
    ['minAge fractional', { minAge: '20.5' }, 'minAge'],
    ['minAge > maxAge', { minAge: '40', maxAge: '30' }, 'maxAge'],
    ['maxDistanceKm 0', { maxDistanceKm: '0' }, 'maxDistanceKm'],
    ['maxDistanceKm 101', { maxDistanceKm: '101' }, 'maxDistanceKm'],
    ['unknown intention', { intentions: 'FOREVER' }, 'intentions'],
    ['lowercase enum value', { smoking: 'never' }, 'smoking'],
    ['unknown language', { languages: 'xx' }, 'languages'],
    ['unknown family plan', { familyPlans: 'MAYBE' }, 'familyPlans'],
    ['empty list entry', { languages: 'nl,,en' }, 'languages'],
    ['empty list', { languages: '' }, 'languages'],
    [
      '7 intentions',
      { intentions: 'LONG_TERM,LONG_TERM,LONG_TERM,LONG_TERM,LONG_TERM,LONG_TERM,CASUAL' },
      'intentions',
    ],
    ['6 languages', { languages: 'nl,en,de,fr,es,it' }, 'languages'],
    ['5 family plans', { familyPlans: 'WANTS,WANTS,OPEN,OPEN,NOT_SURE' }, 'familyPlans'],
    ['5 smoking values', { smoking: 'NEVER,NEVER,NEVER,NEVER,NEVER' }, 'smoking'],
    ['ANY mixed with others', { smoking: 'ANY,NEVER' }, 'smoking'],
    ['ANY twice', { intentions: 'ANY,ANY' }, 'intentions'],
  ])('rejects %s', async (_name, query, property) => {
    expect(await errorsFor(query)).toContain(property);
  });

  it('accepts ANY alone on every list filter', async () => {
    expect(
      await errorsFor({ intentions: 'ANY', languages: 'ANY', familyPlans: 'ANY', smoking: 'ANY' })
    ).toEqual([]);
  });

  it.each(['religion', 'politics', 'religions', 'height'])(
    'rejects the non-filter param %s (not filterable)',
    async (key) => {
      expect(await errorsFor({ [key]: 'X' })).toContain(key);
    }
  );
});
