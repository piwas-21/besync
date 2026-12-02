/**
 * Notification content - privacy and naming rules
 */

import {
  NotificationType,
  PREFERENCE_KEY,
  buildPushContent,
  firstName,
} from './notification-content';

describe('QUIET_REMINDER content', () => {
  it('names the person waiting, has no message text, and follows the message opt-out', () => {
    const content = buildPushContent(
      NotificationType.QUIET_REMINDER,
      { otherUserId: 'u2', conversationId: 'c1' },
      'Lotte'
    );

    expect(content.body).toBe('Lotte is waiting for your reply — answer or close kindly.');
    expect(content.data).toEqual({
      type: 'QUIET_REMINDER',
      otherUserId: 'u2',
      otherUserName: 'Lotte',
      conversationId: 'c1',
    });
    expect(PREFERENCE_KEY[NotificationType.QUIET_REMINDER]).toBe('newMessage');
  });
});

describe('DATE_CHECK_IN content (T-071)', () => {
  it('is the fixed text; data holds no name, no other user id and no place', () => {
    const content = buildPushContent(
      NotificationType.DATE_CHECK_IN,
      { otherUserId: 'u2', conversationId: 'c1', planId: 'p1' },
      'Lotte'
    );

    expect(content.body).toBe('How is your date going? Tap to check in.');
    expect(content.data).toEqual({ type: 'DATE_CHECK_IN', conversationId: 'c1', planId: 'p1' });
    expect(JSON.stringify(content)).not.toMatch(/Lotte|u2/);
  });

  it('has no preference switch (the user asked for it)', () => {
    expect(PREFERENCE_KEY[NotificationType.DATE_CHECK_IN]).toBeNull();
  });
});

describe('DATE_PLAN content (T-074)', () => {
  const BODIES = {
    proposed: 'You have a new date proposal. Open the chat to answer.',
    accepted: 'Your date is confirmed.',
    declined: 'Your date proposal was not accepted this time.',
    cancelled: 'A planned date was cancelled.',
  } as const;

  it.each(Object.entries(BODIES))(
    'AC9: %s has the fixed lock-screen text and only type, kind, conversation and plan in data',
    (kind, body) => {
      const content = buildPushContent(
        NotificationType.DATE_PLAN,
        {
          otherUserId: 'u2',
          conversationId: 'c1',
          planId: 'p1',
          kind: kind as keyof typeof BODIES,
        },
        'Lotte'
      );

      expect(content.title).toBe('BeSync');
      expect(content.body).toBe(body);
      expect(content.data).toEqual({
        type: 'DATE_PLAN',
        kind,
        conversationId: 'c1',
        planId: 'p1',
      });
      expect(JSON.stringify(content)).not.toMatch(/Lotte|u2|otherUser|Cafe|\d{1,2}:\d{2}|\d{4}-/);
    }
  );

  it('needs a kind: there is no default', () => {
    expect(() =>
      buildPushContent(NotificationType.DATE_PLAN, { otherUserId: 'u2' }, 'Lotte')
    ).toThrow('DATE_PLAN content needs a kind');
  });

  it('is gated by the newMessage switch', () => {
    expect(PREFERENCE_KEY[NotificationType.DATE_PLAN]).toBe('newMessage');
  });
});

describe('CONVERSATION_CLOSED content (T-200)', () => {
  it('has the fixed lock-screen text and only type and conversation in data', () => {
    const content = buildPushContent(
      NotificationType.CONVERSATION_CLOSED,
      { otherUserId: 'u2', conversationId: 'c1' },
      'Lotte'
    );

    expect(content.title).toBe('BeSync');
    expect(content.body).toBe('A chat was closed with a kind goodbye. Tap to read it.');
    expect(content.data).toEqual({ type: 'CONVERSATION_CLOSED', conversationId: 'c1' });
    expect(JSON.stringify(content)).not.toMatch(/Lotte|u2|otherUser/);
  });

  it('is gated by the newMessage switch', () => {
    expect(PREFERENCE_KEY[NotificationType.CONVERSATION_CLOSED]).toBe('newMessage');
  });
});

describe('firstName', () => {
  it.each([
    ['Anna Maria Jansen', 'Anna'],
    ['  Bob  ', 'Bob'],
    ['Cher', 'Cher'],
  ])('%j -> %s', (input, expected) => {
    expect(firstName(input)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['   ']])('%j falls back to Someone', (input) => {
    expect(firstName(input)).toBe('Someone');
  });

  it('caps very long names', () => {
    expect(firstName('x'.repeat(200))).toHaveLength(30);
  });
});

describe('buildPushContent', () => {
  it('NEW_MESSAGE body is "New message from <first name>" and carries navigation data', () => {
    const content = buildPushContent(
      NotificationType.NEW_MESSAGE,
      { otherUserId: 'u2', conversationId: 'c1' },
      'Anna'
    );

    expect(content.body).toBe('New message from Anna');
    expect(content.data).toEqual({
      type: 'NEW_MESSAGE',
      otherUserId: 'u2',
      otherUserName: 'Anna',
      conversationId: 'c1',
    });
  });

  it('NEW_MATCH carries the match id and no conversation id', () => {
    const content = buildPushContent(
      NotificationType.NEW_MATCH,
      { otherUserId: 'u2', matchId: 'm1' },
      'Anna'
    );

    expect(content.body).toBe('New match: Anna');
    expect(content.data).toEqual({
      type: 'NEW_MATCH',
      otherUserId: 'u2',
      otherUserName: 'Anna',
      matchId: 'm1',
    });
  });
});
