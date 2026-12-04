/**
 * Swagger metadata of the discovery endpoints, as one decorator bundle per route.
 * `DiscoveryController` applies them next to the route, throttle and guard decorators.
 *
 * @module Connection/Discovery
 */

import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

export const DocFeed = () =>
  applyDecorators(
    ApiResponse({ status: HttpStatus.OK, description: 'Discovery feed returned' }),
    ApiOperation({
      summary: 'Get discovery feed',
      description:
        'Returns a curated list of profiles. Free users get 10 picks/day, ' +
        'Premium users get 25. Ordered by karma score. Optional filters; the Premium ones ' +
        '(`premiumKeys` of GET /discovery/filters) are ignored for a caller without Premium and named in ' +
        '`filters.paused`. The effective filters are returned as `filters`.',
    })
  );

export const DocFilterCount = () =>
  applyDecorators(
    ApiResponse({ status: HttpStatus.OK, description: '{ count, capped, advice? }' }),
    ApiOperation({
      summary: 'Approximate count for a filter set',
      description:
        'Same query as the feed. Rounded up to a multiple of 5 and capped at 50 (`capped`), so it ' +
        "cannot single out one profile. Respects blocks, pauses, exclusions and other people's " +
        'dealbreakers. When low, `advice` names the dealbreaker whose removal adds the most people.',
    })
  );

export const DocFilterSettings = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Saved filter settings (follow the account)',
      description:
        'Also `premiumKeys` (the Premium filters), `premium` and `paused` (Premium keys with a saved ' +
        'value while the caller has no Premium).',
    })
  );

export const DocSaveFilterSettings = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Save filter settings (replaces them)',
      description:
        'Without Premium: saved Premium values are kept when absent from the body, `ANY` or `clear` ' +
        'removes one, and a new Premium value or dealbreaker is 403 PREMIUM_FILTER_REQUIRED.',
    })
  );

export const DocVaultNotice = () =>
  applyDecorators(ApiOperation({ summary: 'Mark the Vault move notice as shown' }));

export const DocResetFilters = () =>
  applyDecorators(ApiOperation({ summary: 'Reset the saved filter settings' }));

export const DocLike = () =>
  applyDecorators(
    ApiResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: "DAILY_LIKES_REACHED: today's allowance is used up ({ code, dailyLimit })",
    }),
    ApiResponse({ status: HttpStatus.OK, description: 'Like recorded, match status returned' }),
    ApiOperation({
      summary: 'Like a profile',
      description:
        'Express interest in a user. If mutual, creates a match. ' +
        'Likes expire after 72 hours (Feature 9). Free users get 10 likes a day, Premium 25 ' +
        "(a day starts at midnight in the user's timezone). Liking someone already liked today " +
        'spends no new pick.',
    })
  );

export const DocSentLikes = () =>
  applyDecorators(ApiOperation({ summary: 'Own sent likes, including the private note' }));

export const DocPass = () =>
  applyDecorators(
    ApiResponse({ status: HttpStatus.OK, description: 'Pass recorded' }),
    ApiOperation({
      summary: 'Pass on a profile',
      description:
        'Skip a profile without liking. BeSync intentionally does not ' +
        'permanently hide passed profiles (anti-dopamine: allow reconsideration).',
    })
  );

export const DocUndoPass = () =>
  applyDecorators(
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'NOTHING_TO_UNDO or UNDO_UNAVAILABLE',
    }),
    ApiResponse({ status: HttpStatus.OK, description: '{ profile }' }),
    ApiOperation({
      summary: 'Undo the last pass',
      description:
        'Free, one step, no Premium gate. Returns the passed profile in the feed shape. ' +
        '404 NOTHING_TO_UNDO when there is no pass to take back (a like clears it, a second undo ' +
        'finds nothing); 404 UNDO_UNAVAILABLE when that person can no longer be shown (blocked, ' +
        'reported, paused, inactive, deleted, liked or matched). The step is spent either way.',
    })
  );

export const DocUndoAvailability = () =>
  applyDecorators(
    ApiResponse({ status: HttpStatus.OK, description: '{ available }' }),
    ApiOperation({ summary: 'Is there a pass to undo?' })
  );
