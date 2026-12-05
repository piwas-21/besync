import { buildFilterWhere, distanceBoundingBox } from './discovery-filter-where';
import type { FeedFilters } from './discovery-filter-types';

const NOW = new Date(2026, 5, 15);
const build = (
  filters: Partial<FeedFilters>,
  pos: { latitude: number; longitude: number } | null
) => buildFilterWhere({ filters: { sources: {}, ...filters } }, pos, NOW);

describe('buildFilterWhere', () => {
  it('is empty when no filter applies', () => {
    expect(build({}, null)).toEqual([]);
  });

  it('turns an age range into a dateOfBirth range one day looser', () => {
    const [clause] = build({ minAge: 30, maxAge: 40 }, null) as [
      { dateOfBirth: { lte: Date; gt: Date } },
    ];
    expect(clause.dateOfBirth.lte).toEqual(new Date(1996, 5, 16));
    expect(clause.dateOfBirth.gt).toEqual(new Date(1985, 5, 14));
  });

  it('keeps a flexible filter out of the where', () => {
    const clauses = build({ minAge: 30, smoking: ['NEVER'], flexible: ['age', 'smoking'] }, null);
    expect(clauses).toEqual([]);
  });

  it('does not let the intention column be hidden, but every other list can be', () => {
    const [intent, smoking] = build({ intentions: ['SERIOUS'], smoking: ['NEVER'] }, null);
    expect(intent).toEqual({ datingMode: { in: ['SERIOUS'] } });
    expect(smoking).toEqual({
      AND: [{ NOT: { hiddenFields: { has: 'smoking' } } }, { smoking: { in: ['NEVER'] } }],
    });
  });

  it('uses hasSome for array columns and a height clause that respects hidden fields', () => {
    const clauses = build({ interests: ['hiking'], minHeightCm: 170 }, null);
    expect(clauses[0]).toEqual({
      AND: [
        { NOT: { hiddenFields: { has: 'interests' } } },
        { interests: { hasSome: ['hiking'] } },
      ],
    });
    expect(clauses[1]).toEqual({
      AND: [{ NOT: { hiddenFields: { has: 'heightCm' } } }, { heightCm: { gte: 170 } }],
    });
  });

  it('adds the verified clause and the distance box in this order', () => {
    const clauses = build(
      { verifiedOnly: true, maxDistanceKm: 10 },
      { latitude: 10, longitude: 10 }
    );
    expect(clauses).toHaveLength(2);
    expect(clauses[0]).toEqual({
      user: { OR: [{ photoVerified: true }, { soulIdVerified: true }] },
    });
    expect(clauses[1]).toHaveProperty('latitude');
  });

  it('skips the distance box without a valid viewer position', () => {
    expect(build({ maxDistanceKm: 10 }, null)).toEqual([]);
  });
});

describe('distanceBoundingBox', () => {
  it('leaves longitude open near the poles', () => {
    expect(distanceBoundingBox({ latitude: 89.99, longitude: 0 }, 50)).not.toHaveProperty(
      'longitude'
    );
  });

  it('bounds latitude and longitude around the viewer', () => {
    const box = distanceBoundingBox({ latitude: 0, longitude: 0 }, 100) as {
      latitude: { gte: number; lte: number };
      longitude: { gte: number; lte: number };
    };
    expect(box.latitude.gte).toBeLessThan(0);
    expect(box.longitude.lte).toBeGreaterThan(0);
  });
});
