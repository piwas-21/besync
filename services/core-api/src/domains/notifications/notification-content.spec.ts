/**
 * Notification content - privacy and naming rules
 */

import { NotificationType, buildPushContent, firstName } from './notification-content';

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
      'Anna',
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
      'Anna',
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
