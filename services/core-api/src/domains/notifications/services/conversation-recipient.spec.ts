import { otherParticipant } from './conversation-recipient';

describe('otherParticipant', () => {
  const match = { user1Id: 'a', user2Id: 'b' };

  it('returns user2 for user1 and the reverse', () => {
    expect(otherParticipant(match, 'a')).toBe('b');
    expect(otherParticipant(match, 'b')).toBe('a');
  });

  it('returns null for someone outside the pair', () => {
    expect(otherParticipant(match, 'c')).toBeNull();
  });
});
