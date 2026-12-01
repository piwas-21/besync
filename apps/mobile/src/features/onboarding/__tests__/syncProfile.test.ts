const mockGetMyPrompts = jest.fn();
const mockSave = jest.fn();
const mockRemove = jest.fn();
jest.mock('../../../api/prompts', () => ({
  promptsApi: {
    getMyPrompts: (...a: unknown[]) => mockGetMyPrompts(...a),
    savePromptAnswer: (...a: unknown[]) => mockSave(...a),
    removePromptAnswer: (...a: unknown[]) => mockRemove(...a),
  },
}));
jest.mock('../../../api/profile', () => ({ profileApi: {} }));

import { savePrompts } from '../syncProfile';
import { EMPTY_DRAFT, type OnboardingDraft } from '../model';

const answer = (promptId: string, text = 'A real answer here') => ({ promptId, text: promptId, answer: text });
const draft = (prompts: OnboardingDraft['prompts']): OnboardingDraft => ({ ...EMPTY_DRAFT, prompts });
const stored = (promptId: string, order: number) => ({ id: `pp-${order}`, promptId, order, answer: 'old' });

describe('savePrompts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSave.mockResolvedValue(undefined);
    mockRemove.mockResolvedValue(undefined);
  });

  it('saves each answered prompt at its position', async () => {
    mockGetMyPrompts.mockResolvedValue([]);
    await savePrompts(draft([answer('a'), answer('b'), answer('c')]));
    expect(mockRemove).not.toHaveBeenCalled();
    expect(mockSave.mock.calls.map(([body]) => [body.promptId, body.order])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
  });

  it('frees positions whose question moved, so swapping two answered prompts saves (no "already used")', async () => {
    mockGetMyPrompts.mockResolvedValue([stored('a', 0), stored('b', 1), stored('c', 2)]);
    await savePrompts(draft([answer('b'), answer('a'), answer('c')]));
    // Positions 0 and 1 hold a question that now lives elsewhere; position 2 is unchanged.
    expect(mockRemove.mock.calls.map(([order]) => order).sort()).toEqual([0, 1]);
    expect(mockRemove.mock.invocationCallOrder[1]).toBeLessThan(mockSave.mock.invocationCallOrder[0]);
    expect(mockSave).toHaveBeenCalledTimes(3);
  });

  it('still saves when the stored prompts cannot be read (first save has nothing to free)', async () => {
    mockGetMyPrompts.mockRejectedValue(new Error('offline'));
    await savePrompts(draft([answer('a'), null, null]));
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});
