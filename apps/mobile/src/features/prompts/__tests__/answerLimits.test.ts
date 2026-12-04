import { isSaveBlocked, MAX_ANSWER_LENGTH, MIN_ANSWER_LENGTH } from '../answerLimits';

describe('answer limits', () => {
  it('keeps the product limits', () => {
    expect(MIN_ANSWER_LENGTH).toBe(5);
    expect(MAX_ANSWER_LENGTH).toBe(300);
  });

  it('blocks saving while saving or too short', () => {
    expect(isSaveBlocked(true, 50)).toBe(true);
    expect(isSaveBlocked(false, MIN_ANSWER_LENGTH - 1)).toBe(true);
  });

  it('allows saving a long enough answer when idle', () => {
    expect(isSaveBlocked(false, MIN_ANSWER_LENGTH)).toBe(false);
  });
});
