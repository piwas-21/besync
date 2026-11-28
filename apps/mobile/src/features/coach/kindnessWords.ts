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

// Words that aim a following insult at the reader.
export const TARGET_WORDS: readonly string[] = [
  'you',
  'youre',
  'ur',
  'u',
  'your',
  'je',
  'jij',
  'jou',
  'jouw',
];

export const NEGATION_WORDS: readonly string[] = ['not', 'never', 'niet', 'geen', 'nooit'];

// Dismissive phrases only count in short messages (see kindness.ts).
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
