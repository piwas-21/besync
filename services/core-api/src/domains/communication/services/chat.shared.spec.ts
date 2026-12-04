import { ForbiddenException } from '@nestjs/common';
import { isParticipant, messageExpiresAt, NOT_PARTICIPANT, refusal } from './chat.shared';

describe('chat.shared', () => {
  describe('refusal', () => {
    it('builds a 403 with the message and code in the body', () => {
      const error = refusal('Not yours', NOT_PARTICIPANT);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect(error.getStatus()).toBe(403);
      expect(error.getResponse()).toEqual({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Not yours',
        code: NOT_PARTICIPANT,
      });
    });
  });

  describe('isParticipant', () => {
    const conversation = { match: { user1Id: 'a', user2Id: 'b' } };

    it('is true for either side of the match', () => {
      expect(isParticipant(conversation, 'a')).toBe(true);
      expect(isParticipant(conversation, 'b')).toBe(true);
    });

    it('is false for anyone else', () => {
      expect(isParticipant(conversation, 'c')).toBe(false);
    });
  });

  describe('messageExpiresAt', () => {
    afterEach(() => jest.useRealTimers());

    it('is 24 hours from now', () => {
      jest.useFakeTimers({ now: new Date('2026-01-01T10:00:00.000Z') });
      expect(messageExpiresAt().toISOString()).toBe('2026-01-02T10:00:00.000Z');
    });
  });
});
