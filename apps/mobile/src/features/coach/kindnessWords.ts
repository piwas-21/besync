// Curated, deliberately mild lists (plain, diacritics-free, apostrophes dropped).
// Matching normalises leetspeak and repeated letters on both sides.
// Slurs are NOT stored in the client: a future server-side list covers them.

export const INSULT_WORDS: readonly string[] = [
  // EN
  'stupid',
  'idiot',
  'ugly',
  'dumb',
  'loser',
  'pathetic',
  'moron',
  // NL
  'dom',
  'stom',
  'lelijk',
  'sukkel',
  'idioot',
  'treurig',
];

// "you idiot": these aim an insult that directly follows.
export const DIRECT_TARGET_WORDS: readonly string[] = ['you', 'u', 'ur', 'youre'];

// "you are stupid", "je bent dom": target + copula (+ one filler) + insult.
export const COPULA_TARGET_WORDS: readonly string[] = ['you', 'u', 'je', 'jij', 'jou'];

export const COPULA_WORDS: readonly string[] = ['are', 're', 'is', 'was', 'bent', 'ben'];

export const FILLER_WORDS: readonly string[] = [
  'so',
  'really',
  'very',
  'a',
  'an',
  'zo',
  'echt',
  'heel',
  'een',
];

export const NEGATION_WORDS: readonly string[] = ['not', 'no', 'never', 'niet', 'geen', 'nooit'];

// Dismissive phrases only count when the message is nearly just the phrase.
export const DISMISSIVE_PHRASES: readonly string[] = [
  'whatever',
  'boring',
  'meh',
  'who cares',
  'maakt niet uit',
  'boeit niet',
  'saai',
];

export const PRESSURE_PHRASES: readonly string[] = [
  'send pics',
  'send me pics',
  'send a pic',
  'send me a pic',
  'send photos',
  'send me photos',
  'send nudes',
  'stuur foto',
  'stuur fotos',
  'stuur een foto',
  'stuur me een foto',
  'stuur me fotos',
  'stuur nudes',
];
