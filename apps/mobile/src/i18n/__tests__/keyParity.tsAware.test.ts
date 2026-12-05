import * as fs from 'fs';
import * as path from 'path';
import { en, nl } from '../dictionary';
import {
  findDuplicateKeys,
  findDynamicKeys,
  findMissingTwins,
  findUnmatchedDynamicKeys,
  findUnspreadNamespaces,
  namespaceKeys,
  spreadNamespaces,
} from './keyParityCheck';

const I18N_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.resolve(I18N_DIR, '..');

const read = (file: string): string => fs.readFileSync(file, 'utf8');
const namespaceFiles = (language: 'en' | 'nl'): string[] =>
  fs
    .readdirSync(path.join(I18N_DIR, language))
    .filter((name) => name.endsWith('.ts'))
    .map((name) => name.replace(/\.ts$/, ''))
    .sort();

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

describe('i18n sources (TypeScript AST)', () => {
  const names = { en: namespaceFiles('en'), nl: namespaceFiles('nl') };

  it('defines no key in two namespaces of one language', () => {
    for (const language of ['en', 'nl'] as const) {
      const namespaces = Object.fromEntries(
        names[language].map((name) => [
          `${language}/${name}.ts`,
          namespaceKeys(`${name}.ts`, read(path.join(I18N_DIR, language, `${name}.ts`))),
        ]),
      );
      expect(findDuplicateKeys(language, namespaces)).toEqual([]);
    }
  });

  it('has an NL twin for every EN namespace file and the reverse', () => {
    expect(findMissingTwins(names.en, names.nl)).toEqual([]);
  });

  it('spreads every namespace file into both dictionaries', () => {
    expect(findUnspreadNamespaces(read(path.join(I18N_DIR, 'dictionary.ts')), names)).toEqual([]);
  });

  it('has dynamic keys whose static head matches an EN and an NL key', () => {
    const dynamicKeys = sourceFiles(SRC_DIR).flatMap((file) =>
      findDynamicKeys(path.relative(SRC_DIR, file).split(path.sep).join('/'), read(file)),
    );
    expect(dynamicKeys.length).toBeGreaterThan(0);
    expect(findUnmatchedDynamicKeys(dynamicKeys, Object.keys(en), Object.keys(nl))).toEqual([]);
  });
});

describe('key parity rules fail on broken sources', () => {
  it('reads keys from a namespace file with a typed or const object', () => {
    expect(namespaceKeys('a.ts', `export const a = { 'a.one': 'x', 'a.two': 'y' } as const;`)).toEqual(['a.one', 'a.two']);
    expect(namespaceKeys('a.ts', `export const a: Translations<typeof en> = { bare: 'x' };`)).toEqual(['bare']);
  });

  it('reads only plain keys of object literals, across declarations, skipping everything else', () => {
    const source = [
      "import { other } from './other';",
      'let pending;',
      "const list = ['not', 'an', 'object'];",
      "export const a = ({ 'a.one': 'x', ...other, ['computed']: 'y', 2: 'z' }) satisfies Record<string, string>;",
      "export const b = { 'b.one': 'x' }, c = { c: 'y' };",
      'function ignored() { return { inner: 1 }; }',
    ].join('\n');
    expect(namespaceKeys('a.ts', source)).toEqual(['a.one', 'b.one', 'c']);
  });

  it('flags a key defined in two namespaces and names both files', () => {
    const failures = findDuplicateKeys('en', {
      'en/a.ts': namespaceKeys('a.ts', `export const a = { 'shared.key': 'x', 'a.only': 'y' } as const;`),
      'en/b.ts': namespaceKeys('b.ts', `export const b = { 'shared.key': 'z' } as const;`),
    });
    expect(failures).toEqual(['[en] key "shared.key" is defined in more than one namespace: en/a.ts, en/b.ts']);
  });

  it('flags an EN file without an NL twin and the reverse', () => {
    expect(findMissingTwins(['a', 'b'], ['a', 'c'])).toEqual([
      'en/b.ts has no nl/b.ts twin',
      'nl/c.ts has no en/c.ts twin',
    ]);
  });

  const dictionary = `
    import { a as en_a } from './en/a';
    import { b as en_b } from './en/b';
    import { a as nl_a } from './nl/a';
    import { b as nl_b } from './nl/b';
    export const en = { ...en_a } as const;
    export const nl = { ...nl_a, ...nl_b };
  `;

  it('flags a namespace the dictionary does not spread, per language', () => {
    expect(spreadNamespaces(dictionary, 'en')).toEqual(['a']);
    expect(spreadNamespaces(dictionary, 'nl')).toEqual(['a', 'b']);
    expect(findUnspreadNamespaces(dictionary, { en: ['a', 'b'], nl: ['a', 'b'] })).toEqual([
      'dictionary.ts does not spread en/b.ts into en',
    ]);
    expect(findUnspreadNamespaces(dictionary, { en: ['a', 'b', 'c'], nl: ['a', 'b'] })).toEqual([
      'dictionary.ts does not spread en/b.ts into en',
      'dictionary.ts does not spread en/c.ts into en',
    ]);
  });

  it('spreads only named imports of the language folder into the object of that name', () => {
    const tricky = `
      import * as all from './en/star';
      import fallback from './en/default';
      import { deep } from './en/nested/deep';
      import { x as en_x } from '../en/x';
      import { util } from 'some-package';
      import { a as en_a } from './en/a';
      import { b as en_b } from './en/b';
      let en;
      const other = { ...en_b };
      export const en2 = { ...en_a };
      export const en = ({ ...all, ...fallback, ...deep, ...en_x, ...util, ...en_a, ...(en_b), ...unknown, key: 'v' });
    `;
    // Any three-segment path whose middle segment is the language counts, '../en/x' included.
    expect(spreadNamespaces(tricky, 'en')).toEqual(['x', 'a']);
    expect(spreadNamespaces(tricky, 'nl')).toEqual([]);
  });

  const source = [
    "const a = `known.${x}.label` as TranslationKey;",
    'const b = t(`gone.${y}`);',
    "const c = tp(`known.${z}`, 2);",
    'const d = `plain.${w}`;',
    'const e = t(`${v}.tail`);',
    "const f = t('static.key');",
    'const g = other(`unrelated.${u}`);',
  ].join('\n');

  it('finds template keys cast to TranslationKey or passed to t/tp, and only those', () => {
    expect(findDynamicKeys('x.ts', source)).toEqual([
      { file: 'x.ts', line: 1, head: 'known.' },
      { file: 'x.ts', line: 2, head: 'gone.' },
      { file: 'x.ts', line: 3, head: 'known.' },
      { file: 'x.ts', line: 5, head: '' },
    ]);
  });

  it('flags a dynamic key whose head matches no EN or NL key, naming file and key', () => {
    const dynamicKeys = findDynamicKeys('x.ts', source);
    expect(findUnmatchedDynamicKeys(dynamicKeys, ['known.a.label'], ['known.a.label'])).toEqual([
      'x.ts:2 dynamic key "gone.${...}" matches no EN key',
      'x.ts:2 dynamic key "gone.${...}" matches no NL key',
    ]);
    expect(findUnmatchedDynamicKeys(dynamicKeys, ['gone.a', 'known.a'], ['known.a'])).toEqual([
      'x.ts:2 dynamic key "gone.${...}" matches no NL key',
    ]);
  });
});
