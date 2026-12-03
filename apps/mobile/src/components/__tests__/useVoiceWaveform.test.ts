import { WAVEFORM_BARS, waveformBarHeights } from '../useVoiceWaveform';

describe('waveformBarHeights', () => {
  it('gives one deterministic height per bar between 0.3 and 0.99', () => {
    const heights = waveformBarHeights('https://cdn.example/voice/abc.m4a');
    expect(heights).toHaveLength(WAVEFORM_BARS);
    expect(heights).toEqual(waveformBarHeights('https://cdn.example/voice/abc.m4a'));
    for (const h of heights) {
      expect(h).toBeGreaterThanOrEqual(0.3);
      expect(h).toBeLessThan(1);
    }
  });

  it('uses the character code of the url, repeating a short url', () => {
    // 'a' = 97 -> 97 % 70 = 27 -> 0.57
    const heights = waveformBarHeights('a', 3);
    expect(heights).toHaveLength(3);
    heights.forEach((h) => expect(h).toBeCloseTo(0.57));
  });

  it('falls back to a seed of 50 for an empty url', () => {
    waveformBarHeights('', 2).forEach((h) => expect(h).toBeCloseTo(0.8));
  });
});
