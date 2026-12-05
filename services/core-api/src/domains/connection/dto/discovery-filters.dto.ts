/**
 * Discover filters (T-118): optional query parameters of `GET /discovery/feed`.
 *
 * All free. Religion and politics are deliberately not query filters. List params are
 * comma-separated; the single value `ANY` switches that filter off. Anything unknown is a 400.
 *
 * T-208: more filters (interests, height, education, exercise, drinking, kids, looking for, star
 * sign, verified only) and `flexible`: the filter keys that are soft (matches rank first, others
 * follow) instead of strict (others are excluded).
 *
 * T-217: preferences are soft by default. `dealbreakers` (at most 3 preference keys, `ANY` alone =
 * none) names the strict ones; when it is given, every other active preference only ranks. Age and
 * distance stay strict (widened only by `runOut`). The same fields are the body of
 * `PUT /discovery/filters`, where the dealbreakers are also stored so they can be mutual.
 */

import type { DiscoveryFeedQuery } from './discovery-filter-keys';
import { Field } from './discovery-filters.fields';

export * from './discovery-filter-keys';
export { parseCsv } from './discovery-filters.decorators';

export class DiscoveryFeedQueryDto implements DiscoveryFeedQuery {
  @Field.minAge()
  minAge?: number;

  @Field.maxAge()
  maxAge?: number;

  @Field.maxDistanceKm()
  maxDistanceKm?: number;

  @Field.intentions()
  intentions?: string[];

  @Field.languages()
  languages?: string[];

  @Field.familyPlans()
  familyPlans?: string[];

  @Field.smoking()
  smoking?: string[];

  @Field.interests()
  interests?: string[];

  @Field.minHeightCm()
  minHeightCm?: number;

  @Field.maxHeightCm()
  maxHeightCm?: number;

  @Field.education()
  education?: string[];

  @Field.exercise()
  exercise?: string[];

  @Field.drinking()
  drinking?: string[];

  @Field.kids()
  kids?: string[];

  @Field.lookingFor()
  lookingFor?: string[];

  @Field.starSign()
  starSign?: string[];

  @Field.cannabis()
  cannabis?: string[];

  @Field.verifiedOnly()
  verifiedOnly?: boolean;

  @Field.flexible()
  flexible?: string[];

  @Field.dealbreakers()
  dealbreakers?: string[];

  @Field.runOut()
  runOut?: boolean;

  @Field.clear()
  clear?: string[];
}
