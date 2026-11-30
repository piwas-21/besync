/**
 * VoiceMessageService - Unit Tests (T-121 D3)
 */

import { VoiceMessageService, VOICE_FALLBACK_TEXT } from './voice-message.service';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CONV = '44444444-4444-4444-8444-444444444444';
const KEY = `voice/${ME}/chat/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`;

function setup() {
  const prisma = { message: { findUnique: jest.fn().mockResolvedValue(null) } };
  const storage = {
    generateChatVoiceKey: jest.fn().mockReturnValue(KEY),
    getPresignedUploadUrl: jest
      .fn()
      .mockResolvedValue({ url: 'https://r2/put', key: KEY, expiresIn: 300 }),
    getPresignedDownloadUrl: jest.fn().mockResolvedValue('https://r2/get?sig=1'),
    getObjectSize: jest.fn().mockResolvedValue(100_000),
  };
  const service = new VoiceMessageService(prisma as never, storage as never);
  return { service, prisma, storage };
}

const voiceDto = (over: Record<string, unknown> = {}) => ({
  conversationId: CONV,
  isVoiceNote: true,
  voiceKey: KEY,
  voiceDurationSec: 12,
  ...over,
});

describe('VoiceMessageService', () => {
  describe('createUpload', () => {
    it('presigns a 300 s audio/mp4 PUT for a private key of the user', async () => {
      const { service, storage } = setup();

      await expect(service.createUpload(ME)).resolves.toEqual({
        voiceKey: KEY,
        uploadUrl: 'https://r2/put',
        expiresIn: 300,
      });
      expect(storage.generateChatVoiceKey).toHaveBeenCalledWith(ME);
      expect(storage.getPresignedUploadUrl).toHaveBeenCalledWith(KEY, 'audio/mp4', 300);
    });
  });

  describe('validateForSend', () => {
    it('returns null for a text message', async () => {
      const { service } = setup();
      await expect(
        service.validateForSend(ME, { conversationId: CONV, content: 'hi' })
      ).resolves.toBeNull();
    });

    it('accepts a valid recording and returns the fields to store', async () => {
      const { service, storage } = setup();
      await expect(service.validateForSend(ME, voiceDto())).resolves.toEqual({
        voiceKey: KEY,
        voiceDurationSec: 12,
      });
      expect(storage.getObjectSize).toHaveBeenCalledWith(KEY);
    });

    it('accepts the bounds 1 s, 60 s and exactly 2 MB', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(2 * 1024 * 1024);
      await expect(
        service.validateForSend(ME, voiceDto({ voiceDurationSec: 1 }))
      ).resolves.toBeTruthy();
      await expect(
        service.validateForSend(ME, voiceDto({ voiceDurationSec: 60 }))
      ).resolves.toBeTruthy();
    });

    it.each([
      ['no key', { voiceKey: undefined }],
      ['no duration', { voiceDurationSec: undefined }],
      ['0 seconds', { voiceDurationSec: 0 }],
      ['61 seconds', { voiceDurationSec: 61 }],
      ['a fractional duration', { voiceDurationSec: 1.5 }],
      ['a malformed key', { voiceKey: 'voice/x/chat/y.m4a' }],
      ['a key outside voice/*/chat/', { voiceKey: `voice/${ME}/prompt.m4a` }],
      [
        'a key of another user',
        { voiceKey: `voice/${OTHER}/chat/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a` },
      ],
    ])('refuses %s with VOICE_INVALID', async (_name, over) => {
      const { service, storage } = setup();
      await expect(service.validateForSend(ME, voiceDto(over))).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_INVALID' },
      });
      expect(storage.getObjectSize).not.toHaveBeenCalled();
    });

    it('refuses voice fields on a message that is not a voice note', async () => {
      const { service } = setup();
      await expect(
        service.validateForSend(ME, { conversationId: CONV, content: 'x', voiceKey: KEY })
      ).rejects.toMatchObject({ response: { code: 'VOICE_INVALID' } });
    });

    it('refuses an object that was never uploaded with VOICE_NOT_FOUND', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(null);
      await expect(service.validateForSend(ME, voiceDto())).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_NOT_FOUND' },
      });
    });

    it('refuses an empty object with VOICE_NOT_FOUND', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(0);
      await expect(service.validateForSend(ME, voiceDto())).rejects.toMatchObject({
        response: { code: 'VOICE_NOT_FOUND' },
      });
    });

    it('refuses an object over 2 MB with VOICE_TOO_LARGE', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(2 * 1024 * 1024 + 1);
      await expect(service.validateForSend(ME, voiceDto())).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_TOO_LARGE' },
      });
    });

    it('refuses a key that already backs a message with VOICE_ALREADY_USED', async () => {
      const { service, prisma, storage } = setup();
      prisma.message.findUnique.mockResolvedValue({ id: 'm1' });
      await expect(service.validateForSend(ME, voiceDto())).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_ALREADY_USED' },
      });
      expect(prisma.message.findUnique).toHaveBeenCalledWith({
        where: { voiceKey: KEY },
        select: { id: true },
      });
      expect(storage.getObjectSize).not.toHaveBeenCalled();
    });
  });

  describe('withPlayback', () => {
    const base = { id: 'm1', content: VOICE_FALLBACK_TEXT } as never;

    it('adds a 1 h presigned GET url and the duration to a voice message', async () => {
      const { service, storage } = setup();
      const result = await service.withPlayback(base, { voiceKey: KEY, voiceDurationSec: 12 });
      expect(result).toMatchObject({ voiceUrl: 'https://r2/get?sig=1', voiceDurationSec: 12 });
      expect(storage.getPresignedDownloadUrl).toHaveBeenCalledWith(KEY, 3600);
    });

    it('leaves a text message untouched (same object, no url)', async () => {
      const { service, storage } = setup();
      const result = await service.withPlayback(base, { voiceKey: null });
      expect(result).toBe(base);
      expect(storage.getPresignedDownloadUrl).not.toHaveBeenCalled();
    });
  });
});
