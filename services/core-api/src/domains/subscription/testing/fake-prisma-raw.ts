/**
 * The set-based reconcile statements of entitlement-reconcile-write.ts, as FakePrisma runs them
 * (the matching of the SQL text is in fake-prisma.ts). Test helper only (not a spec).
 */

type Row = Record<string, unknown>;

/**
 * The row statement. Bound values in template order: updated_at, then the unnest arrays ids,
 * user ids, statuses, frozen flags, frozen-at text ('' = NULL), starts, ends, remaining days.
 * Returns the number of rows updated, like PostgreSQL (unknown ids are not matched).
 */
export function updateRowsRaw(subscriptions: Map<string, Row>, args: unknown[]): number {
  const [, updatedAt, ids, userIds, statuses, frozen, frozenAts, starts, ends, remaining] =
    args as [
      unknown,
      string,
      string[],
      string[],
      string[],
      boolean[],
      string[],
      string[],
      string[],
      number[],
    ];
  let count = 0;
  ids.forEach((id, i) => {
    const row = subscriptions.get(id);
    if (!row) return;
    count += 1;
    subscriptions.set(id, {
      ...row,
      userId: userIds[i],
      status: statuses[i],
      isFrozen: frozen[i],
      frozenAt: frozenAts[i] ? new Date(frozenAts[i]!) : null,
      startDate: new Date(starts[i]!),
      endDate: new Date(ends[i]!),
      remainingDays: remaining[i],
      updatedAt: new Date(updatedAt),
    });
  });
  return count;
}

/** The user statement: updated_at, then ids, tiers, expiry text ('' = NULL). */
export function updateUsersRaw(users: Map<string, Row>, args: unknown[]): number {
  const [, updatedAt, ids, tiers, expires] = args as [
    unknown,
    string,
    string[],
    string[],
    string[],
  ];
  let count = 0;
  ids.forEach((id, i) => {
    const user = users.get(id);
    if (!user) return;
    count += 1;
    users.set(id, {
      ...user,
      subscriptionTier: tiers[i],
      subscriptionExpires: expires[i] ? new Date(expires[i]!) : null,
      updatedAt: new Date(updatedAt),
    });
  });
  return count;
}
