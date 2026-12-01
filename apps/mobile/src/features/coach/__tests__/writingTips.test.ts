import { getWritingTips, MAX_TIPS } from '../writingTips';

describe('getWritingTips', () => {
  it('has no tips for empty text', () => {
    expect(getWritingTips('   ', 'prompt')).toEqual([]);
  });

  it('flags too short text', () => {
    expect(getWritingTips('I bake bread', 'prompt')).toEqual(['tooShort']);
    expect(getWritingTips('x'.repeat(50), 'bio')).toEqual(['tooShort']);
  });

  it('flags generic phrases in EN and NL', () => {
    expect(getWritingTips('I love to travel and good food', 'prompt')).toContain('generic');
    expect(getWritingTips('Ik hou van reizen en gezelligheid', 'prompt')).toContain('generic');
  });

  it('flags all capitals', () => {
    expect(getWritingTips('I LOVE LONG WALKS ON THE BEACH WITH FRIENDS', 'prompt')[0]).toBe('allCaps');
  });

  it('flags a long enough text with nothing specific in it', () => {
    expect(getWritingTips('i enjoy spending time with friends and relaxing at home on weekends', 'prompt')).toEqual(['noDetail']);
  });

  it('accepts text with a number, a name in mid sentence or a long text', () => {
    expect(getWritingTips('i once walked 30 kilometres along the coast just for lunch', 'prompt')).toEqual([]);
    expect(getWritingTips('i once cycled to Texel just for a warm stroopwafel at sunrise', 'prompt')).toEqual([]);
    expect(getWritingTips('Ik hou van koken. Vooral Italiaans eten met vrienden in een kleine keuken', 'prompt')).toEqual([]);
  });

  it('gives at most two tips, never changes the text and returns kinds only', () => {
    const text = 'TRAVEL TRAVEL TRAVEL';
    const tips = getWritingTips(text, 'prompt');
    expect(tips.length).toBeLessThanOrEqual(MAX_TIPS);
    expect(tips).toEqual(['allCaps', 'generic']);
    expect(text).toBe('TRAVEL TRAVEL TRAVEL');
  });
});
