import { getLocales } from 'expo-localization';
import { defaultHeightUnit, formatHeightValue } from '../filters/heightUnits';
import { ageHeading, distanceHeading, heightHeading } from '../filters/rangeLabels';

jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => [{ languageCode: 'en', measurementSystem: 'metric' }]) }));

describe('range headings (T-216)', () => {
  it('age reads 25–34, and the top end reads 80+', () => {
    expect(ageHeading({ minAge: 25, maxAge: 34 })).toBe('25–34');
    expect(ageHeading({ minAge: 25, maxAge: 80 })).toBe('25–80+');
    expect(ageHeading({ minAge: 18, maxAge: 80 })).toBe('18–80+');
    expect(ageHeading({ minAge: 80, maxAge: 80 })).toBe('80+');
    expect(ageHeading({ minAge: 30, maxAge: 30 })).toBe('30');
  });

  it('distance reads "Up to 40 km", and the 100+ end reads "No limit"', () => {
    expect(distanceHeading(40)).toBe('Up to 40 km');
    expect(distanceHeading(1)).toBe('Up to 1 km');
    expect(distanceHeading(99)).toBe('Up to 99 km');
    expect(distanceHeading(100)).toBe('No limit');
  });

  it('height reads in the chosen unit, with open ends', () => {
    const open = { minHeightCm: 140, maxHeightCm: 210 };
    expect(heightHeading(open, 'cm')).toBe('Any height');
    expect(heightHeading({ minHeightCm: 165, maxHeightCm: 185 }, 'cm')).toBe('165–185 cm');
    expect(heightHeading({ minHeightCm: 170, maxHeightCm: 210 }, 'cm')).toBe('From 170 cm');
    expect(heightHeading({ minHeightCm: 140, maxHeightCm: 180 }, 'cm')).toBe('Up to 180 cm');
    expect(heightHeading({ minHeightCm: 165, maxHeightCm: 185 }, 'ft')).toBe('5\'5"–6\'1"');
    expect(heightHeading({ minHeightCm: 140, maxHeightCm: 180 }, 'ft')).toBe('Up to 5\'11"');
  });
});

describe('height units (T-216)', () => {
  const locales = getLocales as jest.Mock;

  it('the device measurement system picks the first unit', () => {
    locales.mockReturnValueOnce([{ measurementSystem: 'us' }]);
    expect(defaultHeightUnit()).toBe('ft');
    locales.mockReturnValueOnce([{ measurementSystem: 'uk' }]);
    expect(defaultHeightUnit()).toBe('ft');
    locales.mockReturnValueOnce([{ measurementSystem: 'metric' }]);
    expect(defaultHeightUnit()).toBe('cm');
    locales.mockReturnValueOnce([]);
    expect(defaultHeightUnit()).toBe('cm');
    locales.mockImplementationOnce(() => {
      throw new Error('no module');
    });
    expect(defaultHeightUnit()).toBe('cm');
  });

  it('formats centimetres and feet with inches', () => {
    expect(formatHeightValue(178, 'cm')).toBe('178 cm');
    expect(formatHeightValue(178, 'cm', false)).toBe('178');
    expect(formatHeightValue(178, 'ft')).toBe('5\'10"');
    expect(formatHeightValue(183, 'ft')).toBe('6\'0"');
    expect(formatHeightValue(140, 'ft')).toBe('4\'7"');
  });
});
