import { codePointLength, containsPhrase, deobfuscateToken, foldText, tokenize } from '../normalize';

describe('normalize helpers', () => {
  it('folds case, diacritics and apostrophes', () => {
    expect(foldText("Gezéllighéid You're")).toBe('gezelligheid youre');
    expect(foldText('foto’s')).toBe('fotos');
  });

  it('tokenizes on non-letters and drops emoji', () => {
    expect(tokenize('hi 😀 there, friend!')).toEqual(['hi', 'there', 'friend']);
  });

  it('deobfuscates leetspeak and repeated letters', () => {
    expect(deobfuscateToken('stupiiid')).toBe('stupid');
    expect(deobfuscateToken('1d10t')).toBe('idiot');
    expect(deobfuscateToken('l3lijk')).toBe('lelijk');
  });

  it('matches contiguous phrases only', () => {
    expect(containsPhrase(['a', 'b', 'c'], ['b', 'c'])).toBe(true);
    expect(containsPhrase(['a', 'b', 'c'], ['a', 'c'])).toBe(false);
    expect(containsPhrase(['a'], [])).toBe(false);
  });

  it('counts code points', () => {
    expect(codePointLength('a😀b')).toBe(3);
  });
});
