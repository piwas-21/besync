/**
 * City suggestions for the home city (T-219). No geocoding provider is configured, so the editor
 * suggests from this bundled list of larger Dutch and Belgian places and always lets the person
 * type any other name. Only the name is stored, never coordinates.
 */

export const BUNDLED_CITIES: readonly string[] = [
  // Netherlands
  'Alkmaar',
  'Almere',
  'Alphen aan den Rijn',
  'Amersfoort',
  'Amstelveen',
  'Amsterdam',
  'Apeldoorn',
  'Arnhem',
  'Assen',
  'Bergen op Zoom',
  'Breda',
  'Delft',
  'Den Bosch',
  'Den Haag',
  'Deventer',
  'Dordrecht',
  'Ede',
  'Eindhoven',
  'Emmen',
  'Enschede',
  'Gouda',
  'Groningen',
  'Haarlem',
  'Heerlen',
  'Helmond',
  'Hilversum',
  'Hoorn',
  'Leeuwarden',
  'Leiden',
  'Lelystad',
  'Maastricht',
  'Nijmegen',
  'Oss',
  'Rotterdam',
  'Roermond',
  'Schiedam',
  'Sittard',
  'Tilburg',
  'Utrecht',
  'Venlo',
  'Vlissingen',
  'Zaandam',
  'Zeist',
  'Zoetermeer',
  'Zwolle',
  // Belgium
  'Aalst',
  'Antwerpen',
  'Brugge',
  'Brussel',
  'Charleroi',
  'Genk',
  'Gent',
  'Hasselt',
  'Kortrijk',
  'Leuven',
  'Liège',
  'Mechelen',
  'Mons',
  'Namur',
  'Oostende',
  'Roeselare',
  'Sint-Niklaas',
  'Turnhout',
];

/** Lowercase without accents or punctuation, so "liege", "Liège" and "LIÈGE" meet. */
export function foldCity(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[-’'.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The suggestions for what the person typed: names that start with it first, then names with a
 * word that starts with it, then names that contain it. At most `limit`, none for an empty query.
 */
export function suggestCities(query: string, limit = 6, cities: readonly string[] = BUNDLED_CITIES): string[] {
  const needle = foldCity(query);
  if (needle === '') return [];
  const starts: string[] = [];
  const words: string[] = [];
  const contains: string[] = [];
  for (const city of cities) {
    const folded = foldCity(city);
    if (folded.startsWith(needle)) starts.push(city);
    else if (folded.split(' ').some((word) => word.startsWith(needle))) words.push(city);
    else if (folded.includes(needle)) contains.push(city);
  }
  return [...starts, ...words, ...contains].slice(0, limit);
}
