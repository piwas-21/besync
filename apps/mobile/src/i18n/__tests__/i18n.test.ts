import { getLocales } from 'expo-localization';
import { en, nl } from '../dictionary';
import { formatDate, getLocale, setLocaleForTests, t, tp } from '..';

jest.mock('expo-localization', () => ({ getLocales: jest.fn() }));
const mockGetLocales = getLocales as jest.MockedFunction<typeof getLocales>;
const device = (languageCode: string | null) =>
  mockGetLocales.mockReturnValue([{ languageCode }] as unknown as ReturnType<typeof getLocales>);

type AnyEntry = string | { one: string; other: string };
const texts = (entry: AnyEntry): string[] => (typeof entry === 'string' ? [entry] : [entry.one, entry.other]);
const placeholders = (entry: AnyEntry): string[] =>
  texts(entry)
    .flatMap((s) => s.match(/\{\w+\}/g) ?? [])
    .sort();

const enEntries = en as Record<string, AnyEntry>;
const nlEntries = nl as Record<string, AnyEntry>;

afterEach(() => setLocaleForTests(null));

describe('dictionary parity', () => {
  it.each([
    ['dates.weekdays', 7],
    ['dates.months', 12],
  ])('%s has %i comma-separated entries in EN and NL', (key, count) => {
    for (const dict of [enEntries, nlEntries]) {
      const parts = (dict[key] as string).split(',');
      expect(parts).toHaveLength(count);
      expect(parts.every((p) => p.trim().length > 0)).toBe(true);
    }
  });

  it('NL has exactly the EN keys', () => {
    expect(Object.keys(nlEntries).sort()).toEqual(Object.keys(enEntries).sort());
  });

  it('has no empty values in either language', () => {
    for (const [name, table] of [['en', enEntries], ['nl', nlEntries]] as const) {
      for (const [key, entry] of Object.entries(table)) {
        for (const text of texts(entry)) {
          expect({ name, key, empty: text.trim() === '' }).toEqual({ name, key, empty: false });
        }
      }
    }
  });

  it('uses the same {placeholders} in EN and NL, and the same entry shape', () => {
    for (const key of Object.keys(enEntries)) {
      expect({ key, plural: typeof nlEntries[key] === 'object' }).toEqual({
        key,
        plural: typeof enEntries[key] === 'object',
      });
      const enHolders = [...new Set(placeholders(enEntries[key]!))];
      const nlHolders = [...new Set(placeholders(nlEntries[key]!))];
      expect({ key, holders: nlHolders }).toEqual({ key, holders: enHolders });
    }
  });
});

describe('removed keys', () => {
  it('has no pause.checking in either language (pause.checkingLabel stays)', () => {
    expect(Object.keys(en)).not.toContain('pause.checking');
    expect(Object.keys(nl)).not.toContain('pause.checking');
    expect(Object.keys(en)).toContain('pause.checkingLabel');
    expect(Object.keys(nl)).toContain('pause.checkingLabel');
  });
});

describe('t, tp and the locale', () => {
  it('returns English text and fills placeholders', () => {
    setLocaleForTests('en');
    expect(t('common.cancel')).toBe('Cancel');
    expect(t('safety.blockConfirm.title', { name: 'Sam' })).toBe('Block Sam?');
  });

  it('returns Dutch text after setLocaleForTests(nl)', () => {
    setLocaleForTests('nl');
    expect(t('common.cancel')).toBe('Annuleren');
    expect(t('safety.menu.block', { name: 'Sam' })).toBe('Sam blokkeren');
  });

  it('follows the device language: nl gives NL, de falls back to EN', () => {
    device('nl');
    expect(getLocale()).toBe('nl');
    setLocaleForTests(null);
    device('de');
    expect(getLocale()).toBe('en');
    expect(t('common.cancel')).toBe('Cancel');
  });

  it('falls back to EN when the language is unknown or the module throws', () => {
    device(null);
    expect(getLocale()).toBe('en');
    setLocaleForTests(null);
    mockGetLocales.mockImplementation(() => {
      throw new Error('no native module');
    });
    expect(getLocale()).toBe('en');
  });

  it('resolves the locale once', () => {
    device('nl');
    expect(getLocale()).toBe('nl');
    device('en');
    expect(getLocale()).toBe('nl');
  });

  it('keeps an unknown placeholder visible instead of printing undefined', () => {
    setLocaleForTests('en');
    expect(t('safety.blockConfirm.title')).toContain('{name}');
  });

  it('picks the plural form by count', () => {
    setLocaleForTests('nl');
    expect(tp('tabs.chat.waiting', 1)).toBe('Chats, 1 wacht op jouw antwoord');
    expect(tp('tabs.chat.waiting', 2)).toBe('Chats, 2 wachten op jouw antwoord');
    expect(tp('tabs.chat.waiting', 0)).toBe('Chats, 0 wachten op jouw antwoord');
    setLocaleForTests('en');
    expect(tp('tabs.chat.waiting', 2)).toBe('Chats, 2 waiting for your reply');
  });

  it('formats dates in the app language, not the device region', () => {
    const day = new Date(2026, 10, 1, 12);
    setLocaleForTests('en');
    expect(formatDate(day)).toBe('11/1/2026');
    setLocaleForTests('nl');
    expect(formatDate(day)).toBe('1-11-2026');
    expect(formatDate(day, { year: 'numeric', month: 'long', day: 'numeric' })).toBe('1 november 2026');
  });
});

describe('shared credential field label', () => {
  it('serves the login, register and delete-account fields in both languages', () => {
    setLocaleForTests('en');
    expect(t('auth.field.credential')).toBe('Password');
    setLocaleForTests('nl');
    expect(t('auth.field.credential')).toBe('Wachtwoord');
  });

  it('has no separate delete-account label or placeholder for it', () => {
    const deleteKeys = Object.keys(enEntries).filter((key) => key.startsWith('account.delete.'));
    expect(deleteKeys).not.toContain('account.delete.passwordLabel');
    expect(deleteKeys).not.toContain('account.delete.passwordPlaceholder');
  });
});
