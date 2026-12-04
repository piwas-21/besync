import {
  PURGE_BATCH_SIZE,
  PURGE_MAX_PER_RUN,
  UUID_RE,
  beginPurge,
  describePurgeError,
  emptySummary,
  finishPurge,
} from './account-purge.steps';

describe('account-purge steps', () => {
  it('emptySummary starts every counter at zero', () => {
    expect(emptySummary()).toEqual({
      candidates: 0,
      purged: 0,
      skipped: 0,
      failed: 0,
      r2Objects: 0,
      pauseRows: 0,
      anonymizedPaymentRows: 0,
    });
    expect(PURGE_BATCH_SIZE).toBeLessThanOrEqual(PURGE_MAX_PER_RUN);
  });

  it('UUID_RE accepts UUIDs only', () => {
    expect(UUID_RE.test('123e4567-e89b-42d3-a456-426614174000')).toBe(true);
    expect(UUID_RE.test('../photos/')).toBe(false);
  });

  it('describePurgeError logs the class and code, never the message', () => {
    expect(describePurgeError(Object.assign(new Error('secret@x.nl'), { code: 'P2002' }))).toBe(
      'Error (P2002)'
    );
    expect(describePurgeError(new TypeError('secret@x.nl'))).toBe('TypeError');
    expect(describePurgeError('text')).toBe('string');
  });

  const txWith = (row: Record<string, unknown> | undefined) =>
    ({
      $queryRaw: jest.fn().mockResolvedValue(row ? [row] : []),
      user: { update: jest.fn() },
    }) as unknown as Parameters<typeof beginPurge>[0] & { user: { update: jest.Mock } };

  it('beginPurge skips a missing row and one that is not DELETED', async () => {
    const now = new Date();
    expect(await beginPurge(txWith(undefined), 'u', now, now)).toEqual({ status: 'skipped' });
    const active = {
      email: 'e',
      account_status: 'ACTIVE',
      deleted_at: now,
      purge_started_at: null,
    };
    expect(await beginPurge(txWith(active), 'u', now, now)).toEqual({ status: 'skipped' });
  });

  it('beginPurge skips a new purge that is not past the cutoff', async () => {
    const deletedAt = new Date('2026-01-10');
    const row = {
      email: 'e',
      account_status: 'DELETED',
      deleted_at: deletedAt,
      purge_started_at: null,
    };
    const tx = txWith(row);
    expect(await beginPurge(tx, 'u', new Date(), new Date('2026-01-01'))).toEqual({
      status: 'skipped',
    });
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('beginPurge stamps a new claim and resumes a started one without re-stamping', async () => {
    const deletedAt = new Date('2026-01-01');
    const now = new Date('2026-03-01');
    const fresh = txWith({
      email: 'e',
      account_status: 'DELETED',
      deleted_at: deletedAt,
      purge_started_at: null,
    });
    expect(await beginPurge(fresh, 'u', now, new Date('2026-02-01'))).toEqual({
      status: 'started',
      email: 'e',
    });
    expect(fresh.user.update).toHaveBeenCalledWith({
      where: { id: 'u' },
      data: { purgeStartedAt: now },
    });

    const resumed = txWith({
      email: 'e',
      account_status: 'DELETED',
      deleted_at: new Date('2026-02-20'),
      purge_started_at: new Date(),
    });
    expect((await beginPurge(resumed, 'u', now, new Date('2026-02-01'))).status).toBe('started');
    expect(resumed.user.update).not.toHaveBeenCalled();
  });

  it('finishPurge skips an unclaimed or reactivated account', async () => {
    const row = {
      email: 'e',
      account_status: 'DELETED',
      deleted_at: new Date(),
      purge_started_at: null,
    };
    expect(await finishPurge(txWith(row), 'u')).toEqual({ status: 'skipped' });
    expect(await finishPurge(txWith(undefined), 'u')).toEqual({ status: 'skipped' });
  });
});
