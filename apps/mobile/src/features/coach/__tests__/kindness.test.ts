import { checkKindness } from '../kindness';
import type { KindnessReason } from '../types';

const nudgeCases: ReadonlyArray<readonly [string, string, KindnessReason]> = [
  // insults aimed at the reader
  ["EN: you're stupid", "You're stupid", 'insult'],
  ['EN: you are so ugly', 'you are so ugly', 'insult'],
  ['EN: you are so stupid', 'you are so stupid', 'insult'],
  ['NL: jij bent echt lelijk', 'jij bent echt lelijk', 'insult'],
  ['EN: you idiot', 'you idiot', 'insult'],
  ['zero-width inside word', 'you​ are stu​pid', 'insult'],
  ['EN: ur dumb', 'ur dumb', 'insult'],
  ['EN: standalone insult', 'stupid', 'insult'],
  ['EN: standalone with punctuation and emoji', 'Idiot!! 😡', 'insult'],
  ['NL: je bent dom', 'Je bent dom', 'insult'],
  ['NL: jij bent lelijk', 'jij bent lelijk', 'insult'],
  ['NL: standalone', 'sukkel', 'insult'],
  // obfuscation
  ['obfuscation: repeated letters', "you're stupiiid", 'insult'],
  ['obfuscation: leet 1 and 0', 'you are stup1d', 'insult'],
  ['obfuscation: leet 3', 'jij bent l3lijk', 'insult'],
  ['obfuscation: leet 0 in idi0t', 'you are an idi0t', 'insult'],
  ['obfuscation: repeated plus case', 'YOU ARE UGGGLY', 'insult'],
  ['diacritics: idióot', 'je bent idióót', 'insult'],
  // dismissive
  ['EN: whatever', 'Whatever.', 'dismissive'],
  ['EN: boring', 'boring', 'dismissive'],
  ['EN: you are boring', "you're boring", 'dismissive'],
  ['EN: who cares', 'who cares', 'dismissive'],
  ['NL: maakt niet uit', 'Maakt niet uit', 'dismissive'],
  ['NL: boeit niet', 'boeit niet echt', 'dismissive'],
  ['NL: saai', 'saai', 'dismissive'],
  ['obfuscation: whateveeer', 'whateveeer', 'dismissive'],
  // pressure
  ['EN: send pics', 'send pics', 'pressure'],
  ['EN: send me pics please', 'Hey, send me pics please', 'pressure'],
  ['EN: send nudes', 'send nudes', 'pressure'],
  ['NL: stuur foto', 'stuur foto', 'pressure'],
  ["NL: stuur een foto's", 'stuur me een foto!', 'pressure'],
  ["NL: stuur foto's with apostrophe", "Stuur foto's", 'pressure'],
  ['pressure wins over insult', 'send pics you idiot', 'pressure'],
];

const quietCases: ReadonlyArray<readonly [string, string]> = [
  ['empty', ''],
  ['friendly', 'Hi! I loved your answer about hiking.'],
  ['self-talk: not stupid enough', "I'm not stupid enough to skip dessert"],
  ['self-talk NL', 'ik ben niet dom genoeg om dat te missen'],
  ['negated: you are not stupid', "you're not stupid at all"],
  ['negated NL: je bent niet dom', 'je bent niet dom'],
  ['insult-word in a long non-targeted sentence', 'That film was so stupid that I laughed the whole time'],
  ['"whatever" in a longer sentence', 'We can do whatever you like this weekend, I am flexible'],
  ['"boring" in a longer sentence', 'My old job was boring but I learned a lot from the team there'],
  ['substring is not a word: dominate', 'You dominate at chess'],
  ['substring is not a word: domestic', 'je domestic life sounds cozy'],
  ['dismissive: phrase inside a friendly sentence', 'Whatever you want 😊'],
  ['dismissive negated EN', 'Not boring at all!'],
  ['dismissive negated NL', 'Niet saai!'],
  ['insult word modifying a noun', 'Did you see that stupid movie?'],
  ['insult after unrelated you', "You know what's stupid? Traffic"],
  ['self insult after thanks', "Thank you, I'm stupid"],
  ['NL question about stom', 'Vind je dat stom?'],
  ['NL dom geluk', 'Heb je dom geluk gehad'],
  ['stoom is not stom', 'je stoom machine is mooi'],
  ['photo talk without pressure', 'I love taking photos of the sea'],
  ['whole word: sendpics-like', 'I will spend pictures of the trip tomorrow'],
];

describe('checkKindness nudges', () => {
  it.each(nudgeCases)('%s', (_name, text, reason) => {
    for (const locale of ['en', 'nl'] as const) {
      expect(checkKindness(text, locale)).toEqual({ nudge: true, reason });
    }
  });
});

describe('checkKindness stays quiet (false positives)', () => {
  it.each(quietCases)('%s', (_name, text) => {
    for (const locale of ['en', 'nl'] as const) {
      expect(checkKindness(text, locale)).toEqual({ nudge: false });
    }
  });
});

describe('checkKindness long input', () => {
  it('handles 5000 chars of plain text', () => {
    expect(checkKindness('hello there '.repeat(417), 'en')).toEqual({ nudge: false });
  });

  it('still finds a phrase at the end of 5000+ chars', () => {
    const text = `${'hello there '.repeat(417)}send pics`;
    expect(checkKindness(text, 'en')).toEqual({ nudge: true, reason: 'pressure' });
  });

  it('handles 5000 repeated letters', () => {
    expect(checkKindness('a'.repeat(5000), 'en')).toEqual({ nudge: false });
  });
});

describe('checkKindness purity', () => {
  it('same input gives same output', () => {
    const text = "you're stupiiid";
    expect(checkKindness(text, 'en')).toEqual(checkKindness(text, 'en'));
  });

  it('does not mutate or retain the input', () => {
    const frozen = Object.freeze(["you're stupid"]);
    const result = checkKindness(frozen[0], 'en');
    expect(frozen[0]).toBe("you're stupid");
    expect(JSON.stringify(result)).not.toContain('stupid');
  });
});
