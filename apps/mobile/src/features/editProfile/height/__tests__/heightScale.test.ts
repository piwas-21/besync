import { buildHeightScale, cmToInches, formatFeetInches, inchesToCm, nearestStop } from '../heightScale';

describe('height scale', () => {
  it('converts between cm and inches, rounded', () => {
    expect(cmToInches(178)).toBe(70);
    expect(inchesToCm(70)).toBe(178);
    expect(formatFeetInches(70)).toBe(`5'10"`);
    expect(formatFeetInches(72)).toBe(`6'0"`);
  });

  it('builds one stop per centimetre', () => {
    const stops = buildHeightScale('cm', 100, 250);
    expect(stops).toHaveLength(151);
    expect(stops[0]).toEqual({ cm: 100, label: '100' });
  });

  it('builds one stop per inch, inside the range, each saving whole cm', () => {
    const stops = buildHeightScale('ft', 100, 250);
    expect(stops[0]!.cm).toBeGreaterThanOrEqual(100);
    expect(stops[stops.length - 1]!.cm).toBeLessThanOrEqual(250);
    expect(stops.find((s) => s.label === `5'10"`)!.cm).toBe(178);
    expect(stops.every((s) => Number.isInteger(s.cm))).toBe(true);
  });

  it('finds the nearest stop, also for a cm between two inches', () => {
    const stops = buildHeightScale('ft', 100, 250);
    expect(stops[nearestStop(stops, 179)]!.label).toBe(`5'10"`);
  });
});
