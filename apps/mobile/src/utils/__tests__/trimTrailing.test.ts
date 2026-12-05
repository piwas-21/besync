import { trimTrailing } from '../trimTrailing';

describe('trimTrailing', () => {
  it('removes the whole trailing run only', () => {
    expect(trimTrailing('a=b==', '=')).toBe('a=b');
    expect(trimTrailing('https://x.test/api///', '/')).toBe('https://x.test/api');
  });

  it('leaves other text alone, including empty and all-trailing values', () => {
    expect(trimTrailing('abc', '=')).toBe('abc');
    expect(trimTrailing('', '=')).toBe('');
    expect(trimTrailing('===', '=')).toBe('');
  });
});
