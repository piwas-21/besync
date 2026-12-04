import { toMyReportItem, userStatus } from './my-reports';

describe('userStatus', () => {
  it.each([
    ['PENDING', null, 'received'],
    ['REVIEWING', 'SUSPEND', 'in_review'],
    ['RESOLVED', 'BAN', 'action_taken'],
    ['RESOLVED', 'NONE', 'reviewed'],
    ['DISMISSED', null, 'reviewed'],
  ])('%s + %s -> %s', (status, action, expected) => {
    expect(userStatus(status, action)).toBe(expected);
  });
});

describe('toMyReportItem', () => {
  const base = {
    id: 'r1',
    createdAt: new Date('2026-01-01'),
    reason: 'SPAM',
    status: 'RESOLVED',
    reviewedAt: new Date('2026-01-02'),
    action: 'NONE',
    reported: { accountStatus: 'ACTIVE', profile: { displayName: 'Ayse' } },
  };

  it('keeps the name and review date of a resolved report', () => {
    expect(toMyReportItem(base)).toEqual({
      id: 'r1',
      createdAt: base.createdAt,
      reason: 'SPAM',
      status: 'reviewed',
      reviewedAt: base.reviewedAt,
      reportedName: 'Ayse',
    });
  });

  it('drops the name for deleted or missing accounts, keeps it for banned ones', () => {
    expect(toMyReportItem({ ...base, reported: null }).reportedName).toBeNull();
    expect(
      toMyReportItem({
        ...base,
        reported: { accountStatus: 'DELETED', profile: { displayName: 'A' } },
      }).reportedName
    ).toBeNull();
    expect(
      toMyReportItem({
        ...base,
        reported: { accountStatus: 'BANNED', profile: { displayName: 'A' } },
      }).reportedName
    ).toBe('A');
  });

  it('hides reviewedAt while the report is still open', () => {
    expect(toMyReportItem({ ...base, status: 'REVIEWING' }).reviewedAt).toBeNull();
  });
});
