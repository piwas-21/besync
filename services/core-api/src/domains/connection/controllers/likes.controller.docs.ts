/** Swagger decorator bundles for LikesController (documentation only, no behaviour). */

import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

export const ApiLikesSummary = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Received likes: count and liked items (never who)',
      description:
        'Any signed-in user. Returns { count, identityVisible, items[{ target }], truncated } ' +
        '(truncated: count is more than the items returned) with no sender data. Same filter ' +
        'for everyone and the same as the next/list views, so the free counter equals what the ' +
        'one-at-a-time view shows (T-221). identityVisible: the caller may fetch the full list.',
    }),
    ApiResponse({ status: HttpStatus.OK, description: '{ count, identityVisible, items }' })
  );

export const ApiLikesNext = () =>
  applyDecorators(
    ApiOperation({
      summary: 'The next received like with the liker, the liked item and the comment',
      description:
        'Any signed-in user (free: one at a time, never blurred). Returns { like, count }: ' +
        '`like` is null when nobody is waiting, `count` includes it. Comments first, then newest ' +
        'first. Blocked, reported, matched, dismissed, paused, deleted and expired are left out, ' +
        'the same filter as the count.',
    }),
    ApiResponse({ status: HttpStatus.OK, description: '{ like, count }' })
  );

export const ApiLikesLikeBack = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Like back a received like (any user, spends no daily like)',
      description:
        'The like must be one the caller can see (404 otherwise). Same result as POST ' +
        '/discovery/like: { success, isMatch, matchId?, openingContext? }.',
    }),
    ApiResponse({ status: HttpStatus.OK, description: '{ success, isMatch }' }),
    ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Like not found' })
  );

export const ApiLikesList = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Received likes with target, note and liker details (Premium)',
      description:
        'Carries the target, the note and a liker { id, displayName, age, photoUrl, verified }. ' +
        'Never the sender private note. 403 PREMIUM_REQUIRED without Premium.',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: '{ likes, total, truncated } (truncated: total is more than the likes returned)',
    }),
    ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'PREMIUM_REQUIRED' })
  );

export const ApiLikesDismiss = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Dismiss a received like ("Not for me", any user)',
      description:
        'Hides the like from the receiver. Always 204, whether or not it matched, so it says ' +
        'nothing about which like ids exist. The liker never sees the dismissal.',
    }),
    ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Done' })
  );
