import { setLocaleForTests } from '../../../i18n';
import { deletionDoneText } from '../deletionDoneText';

afterEach(() => setLocaleForTests(null));

describe('deletionDoneText', () => {
  it('formats the completion date in the app language, not the device locale', () => {
    const day = new Date(2026, 10, 1, 12).toISOString();
    setLocaleForTests('en');
    expect(deletionDoneText('Done.', day)).toContain('11/1/2026');
    setLocaleForTests('nl');
    expect(deletionDoneText('Klaar.', day)).toContain('1-11-2026');
  });

  it('omits the date line when it does not parse', () => {
    expect(deletionDoneText('Done.', 'nope')).toBe('Done.');
  });
});
