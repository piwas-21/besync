import { parseNotificationTarget } from '../notificationTarget';

describe('parseNotificationTarget: DATE_PLAN (T-085)', () => {
  it('opens the conversation thread for a valid payload', () => {
    expect(
      parseNotificationTarget({ type: 'DATE_PLAN', kind: 'proposed', conversationId: 'c1', planId: 'p1' }),
    ).toEqual({ kind: 'datePlan', conversationId: 'c1' });
  });

  it.each(['proposed', 'accepted', 'declined', 'cancelled', 'something_new'])(
    'routes kind %s the same way (kind is not needed for routing)',
    (kind) => {
      expect(parseNotificationTarget({ type: 'DATE_PLAN', kind, conversationId: 'c1' })).toEqual({
        kind: 'datePlan',
        conversationId: 'c1',
      });
    },
  );

  it('carries no name or user id (the payload has none)', () => {
    const target = parseNotificationTarget({ type: 'DATE_PLAN', kind: 'accepted', conversationId: 'c1', planId: 'p1' });
    expect(target).not.toHaveProperty('otherUserName');
    expect(target).not.toHaveProperty('otherUserId');
  });

  it.each([
    [{ type: 'DATE_PLAN', kind: 'proposed', planId: 'p1' }],
    [{ type: 'DATE_PLAN', conversationId: '' }],
    [{ type: 'DATE_PLAN', conversationId: 42 }],
  ])('returns null without a usable conversationId: %j', (data) => {
    expect(parseNotificationTarget(data)).toBeNull();
  });
});

describe('parseNotificationTarget: DATE_CHECK_IN (T-100)', () => {
  it('opens the conversation thread like DATE_PLAN', () => {
    expect(parseNotificationTarget({ type: 'DATE_CHECK_IN', conversationId: 'c1', planId: 'p1' })).toEqual({
      kind: 'datePlan',
      conversationId: 'c1',
    });
  });

  it('carries no name or user id', () => {
    const target = parseNotificationTarget({ type: 'DATE_CHECK_IN', conversationId: 'c1' });
    expect(target).not.toHaveProperty('otherUserName');
    expect(target).not.toHaveProperty('otherUserId');
  });

  it.each([
    [{ type: 'DATE_CHECK_IN' }],
    [{ type: 'DATE_CHECK_IN', planId: 'p1' }],
    [{ type: 'DATE_CHECK_IN', conversationId: '' }],
    [{ type: 'DATE_CHECK_IN', conversationId: 7 }],
  ])('returns null without a usable conversationId: %j', (data) => {
    expect(parseNotificationTarget(data)).toBeNull();
  });
});

describe('parseNotificationTarget: CONVERSATION_CLOSED (T-200)', () => {
  it('opens the conversation thread like DATE_PLAN', () => {
    expect(parseNotificationTarget({ type: 'CONVERSATION_CLOSED', conversationId: 'c1' })).toEqual({
      kind: 'datePlan',
      conversationId: 'c1',
    });
  });

  it.each([
    [{ type: 'CONVERSATION_CLOSED' }],
    [{ type: 'CONVERSATION_CLOSED', conversationId: '' }],
    [{ type: 'CONVERSATION_CLOSED', conversationId: 7 }],
  ])('returns null without a usable conversationId: %j', (data) => {
    expect(parseNotificationTarget(data)).toBeNull();
  });
});

describe('parseNotificationTarget: existing types', () => {
  it('keeps NEW_MESSAGE and NEW_MATCH and ignores unknown or invalid data', () => {
    expect(
      parseNotificationTarget({ type: 'NEW_MESSAGE', conversationId: 'c1', otherUserId: 'u', otherUserName: 'Sam' }),
    ).toEqual({ kind: 'message', conversationId: 'c1', otherUserId: 'u', otherUserName: 'Sam' });
    expect(parseNotificationTarget({ type: 'NEW_MATCH' })).toEqual({ kind: 'match' });
    expect(parseNotificationTarget({ type: 'SOMETHING_ELSE', conversationId: 'c1' })).toBeNull();
    expect(parseNotificationTarget(null)).toBeNull();
    expect(parseNotificationTarget('x')).toBeNull();
  });
});
