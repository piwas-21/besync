/** Reading the three birthday fields: a real date, and 18 or older (the legal gate). */

export const MIN_BIRTH_YEAR = 1920;
export const MAX_BIRTH_YEAR = 2020;
const ADULT_AGE = 18;

export type BirthdateResult =
  | { status: 'ok'; iso: string }
  | { status: 'incomplete' }
  | { status: 'invalid' }
  | { status: 'under18' };

function isUnderAge(dob: Date, today: Date): boolean {
  const age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  return (
    age < ADULT_AGE ||
    (age === ADULT_AGE && (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())))
  );
}

/** `incomplete` while a field is empty or the year has fewer than four digits; `invalid` for a date that does not exist. */
export function parseBirthdate(day: string, month: string, year: string, today: Date = new Date()): BirthdateResult {
  if (day === '' || month === '' || year.length < 4) return { status: 'incomplete' };
  const d = Number.parseInt(day, 10);
  const m = Number.parseInt(month, 10);
  const y = Number.parseInt(year, 10);
  if (!d || !m || !y || d < 1 || d > 31 || m < 1 || m > 12 || y < MIN_BIRTH_YEAR || y > MAX_BIRTH_YEAR) {
    return { status: 'invalid' };
  }
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return { status: 'invalid' };
  if (isUnderAge(date, today)) return { status: 'under18' };
  return { status: 'ok', iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
}
