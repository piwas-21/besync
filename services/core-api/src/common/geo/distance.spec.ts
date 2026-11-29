import {
  haversineKm,
  MAX_PUBLIC_DISTANCE_KM,
  publicDistanceKm,
  toPublicDistanceKm,
} from './distance';

const AMSTERDAM = { latitude: 52.3676, longitude: 4.9041 };
const UTRECHT = { latitude: 52.0907, longitude: 5.1214 };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006 };

describe('haversineKm', () => {
  it('is 0 for the same point', () => {
    expect(haversineKm(52.37, 4.9, 52.37, 4.9)).toBe(0);
  });

  it('matches known distances (Amsterdam - Utrecht ~35 km, Amsterdam - New York ~5860 km)', () => {
    expect(haversineKm(52.3676, 4.9041, 52.0907, 5.1214)).toBeGreaterThan(33);
    expect(haversineKm(52.3676, 4.9041, 52.0907, 5.1214)).toBeLessThan(36);
    expect(haversineKm(52.3676, 4.9041, 40.7128, -74.006)).toBeGreaterThan(5800);
    expect(haversineKm(52.3676, 4.9041, 40.7128, -74.006)).toBeLessThan(5900);
  });

  it('is symmetric and survives antipodal points', () => {
    expect(haversineKm(10, 20, 30, 40)).toBeCloseTo(haversineKm(30, 40, 10, 20), 9);
    expect(Number.isFinite(haversineKm(0, 0, 0, 180))).toBe(true);
  });
});

describe('toPublicDistanceKm', () => {
  it('rounds to whole kilometres', () => {
    expect(toPublicDistanceKm(34.4)).toBe(34);
    expect(toPublicDistanceKm(34.6)).toBe(35);
  });

  it('0 means "under 1 km"', () => {
    expect(toPublicDistanceKm(0)).toBe(0);
    expect(toPublicDistanceKm(0.49)).toBe(0);
  });

  it('caps at 100 ("100+ km")', () => {
    expect(toPublicDistanceKm(99.4)).toBe(99);
    expect(toPublicDistanceKm(100)).toBe(100);
    expect(toPublicDistanceKm(100.6)).toBe(MAX_PUBLIC_DISTANCE_KM);
    expect(toPublicDistanceKm(5860)).toBe(100);
  });

  it('never returns a negative or non-finite value', () => {
    expect(toPublicDistanceKm(-5)).toBe(0);
    expect(toPublicDistanceKm(NaN)).toBe(0);
  });
});

describe('publicDistanceKm', () => {
  it('returns whole km between two people', () => {
    const km = publicDistanceKm(AMSTERDAM, UTRECHT);
    expect(Number.isInteger(km)).toBe(true);
    expect(km).toBeGreaterThanOrEqual(34);
    expect(km).toBeLessThanOrEqual(36);
  });

  it('caps far away people at 100', () => {
    expect(publicDistanceKm(AMSTERDAM, NEW_YORK)).toBe(100);
  });

  it('is undefined when either position is missing or invalid', () => {
    expect(publicDistanceKm(null, UTRECHT)).toBeUndefined();
    expect(publicDistanceKm(AMSTERDAM, undefined)).toBeUndefined();
    expect(publicDistanceKm({ latitude: null, longitude: 4 }, UTRECHT)).toBeUndefined();
    expect(publicDistanceKm(AMSTERDAM, { latitude: 52, longitude: null })).toBeUndefined();
    expect(publicDistanceKm(AMSTERDAM, { latitude: 91, longitude: 0 })).toBeUndefined();
    expect(publicDistanceKm(AMSTERDAM, { latitude: NaN, longitude: 0 })).toBeUndefined();
  });

  describe('trilateration mitigation: positions are snapped to a ~1 km grid first', () => {
    it('is 0 ("under 1 km") for two people in the same grid cell', () => {
      expect(
        publicDistanceKm(
          { latitude: 52.3641, longitude: 4.9012 },
          { latitude: 52.3649, longitude: 4.9049 }
        )
      ).toBe(0);
    });

    it('gives the same answer for target positions inside one grid cell (sub-km moves are invisible)', () => {
      const viewer = { latitude: 52.0, longitude: 4.0 };
      const a = publicDistanceKm(viewer, { latitude: 52.2101, longitude: 4.3101 });
      const b = publicDistanceKm(viewer, { latitude: 52.2149, longitude: 4.3149 });
      expect(a).toBe(b);
    });

    it('does not depend on viewer/target order', () => {
      expect(publicDistanceKm(AMSTERDAM, UTRECHT)).toBe(publicDistanceKm(UTRECHT, AMSTERDAM));
    });
  });
});
