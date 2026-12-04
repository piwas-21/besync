/** Row matching, updates and promise plumbing shared by the in-memory Prisma fake. */

export type Row = Record<string, any>;

export function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('in' in cond) return (cond.in as unknown[]).includes(value);
      if ('not' in cond) return value !== cond.not;
      if ('notIn' in cond) return !(cond.notIn as unknown[]).includes(value);
    }
    return value === cond;
  });
}

export function applyData(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && !(value instanceof Date) && 'increment' in value) {
      next[key] = (next[key] ?? 0) + (value as { increment: number }).increment;
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function uniqueViolation(): Error {
  return Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
}

/**
 * Runs a synchronous body and hands its outcome back as a promise: a throw becomes a rejection,
 * never a synchronous throw, so the fake keeps Prisma's contract (every method returns a promise).
 */
export function settled<T>(run: () => T): Promise<T> {
  try {
    return Promise.resolve(run());
  } catch (error) {
    return Promise.reject(error);
  }
}
