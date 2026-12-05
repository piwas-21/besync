import { getApiErrorCode, isDailyLikesReached, isProfilePaused, isYourTurnLimit } from '../apiError';

const apiError = (status: number, data: unknown) => ({ response: { status, data } });

describe('getApiErrorCode', () => {
  it('reads response.data.code', () => {
    expect(getApiErrorCode(apiError(409, { code: 'CONVERSATION_CLOSED' }))).toBe(
      'CONVERSATION_CLOSED'
    );
  });

  it.each([null, undefined, 'boom', new Error('x'), apiError(500, {}), apiError(500, undefined)])(
    'is null for %p',
    (err) => {
      expect(getApiErrorCode(err)).toBeNull();
    }
  );

  it('ignores a non-string code', () => {
    expect(getApiErrorCode(apiError(400, { code: 42 }))).toBeNull();
  });
});

describe('isYourTurnLimit', () => {
  it('returns count and cap for the 409 YOUR_TURN_LIMIT', () => {
    expect(
      isYourTurnLimit(apiError(409, { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 }))
    ).toEqual({ count: 6, cap: 6 });
  });

  it('falls back to the default cap when the body omits numbers', () => {
    expect(isYourTurnLimit(apiError(409, { code: 'YOUR_TURN_LIMIT' }))).toEqual({
      count: 6,
      cap: 6,
    });
  });

  it('is null for other errors', () => {
    expect(isYourTurnLimit(apiError(409, { code: 'CONVERSATION_CLOSED' }))).toBeNull();
    expect(isYourTurnLimit(apiError(400, { code: 'YOUR_TURN_LIMIT' }))).toBeNull();
    expect(isYourTurnLimit(new Error('network'))).toBeNull();
    expect(isYourTurnLimit(undefined)).toBeNull();
  });
});

describe('isDailyLikesReached', () => {
  it('is true for the 429 DAILY_LIKES_REACHED', () => {
    expect(isDailyLikesReached(apiError(429, { code: 'DAILY_LIKES_REACHED', dailyLimit: 10 }))).toBe(
      true
    );
  });

  it.each([
    apiError(429, { message: 'Too Many Requests' }), // a plain rate limit
    apiError(429, { code: 'SOMETHING_ELSE' }),
    apiError(400, { code: 'DAILY_LIKES_REACHED' }),
    new Error('x'),
    null,
  ])('is false for %p', (err) => {
    expect(isDailyLikesReached(err)).toBe(false);
  });
});

describe('isProfilePaused', () => {
  it('is true for the 409 PROFILE_PAUSED', () => {
    expect(isProfilePaused(apiError(409, { code: 'PROFILE_PAUSED' }))).toBe(true);
  });

  it.each([
    apiError(404, { code: 'PROFILE_PAUSED' }),
    apiError(409, { code: 'YOUR_TURN_LIMIT' }),
    apiError(409, {}),
    new Error('x'),
    null,
  ])('is false for %p', (err) => {
    expect(isProfilePaused(err)).toBe(false);
  });
});
