/**
 * VoiceMessageService - Unit Tests (T-121 D3, copy on send)
 */

import { VoiceMessageService, VOICE_FALLBACK_TEXT } from './voice-message.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CONV = '44444444-4444-4444-8444-444444444444';
const UPLOAD = `voice/${ME}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`;
const FINAL = `voice/${ME}/chat/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.m4a`;
const MB = 1024 * 1024;

function setup() {
  const storage = {
    generateChatVoiceUploadKey: jest.fn().mockReturnValue(UPLOAD),
    generateChatVoiceKey: jest.fn().mockReturnValue(FINAL),
    getPresignedUploadUrl: jest
      .fn()
      .mockResolvedValue({ url: 'https://r2/put', key: UPLOAD, expiresIn: 120 }),
    getPresignedDownloadUrl: jest.fn().mockResolvedValue('https://r2/get?sig=1'),
    getObjectSize: jest.fn().mockResolvedValue(100_000),
    copyObject: jest.fn().mockResolvedValue(undefined),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };
  const records = new RecordStoreService(createMockRedisService());
  return { service: new VoiceMessageService(storage as never, records), storage, records };
}

const voiceDto = (over: Record<string, unknown> = {}) => ({
  conversationId: CONV,
  isVoiceNote: true,
  voiceKey: UPLOAD,
  voiceDurationSec: 12,
  ...over,
});

describe('VoiceMessageService', () => {
  describe('createUpload', () => {
    it('presigns a 120 s audio/mp4 PUT for a chat-upload key of the user', async () => {
      const { service, storage } = setup();

      await expect(service.createUpload(ME)).resolves.toEqual({
        voiceKey: UPLOAD,
        uploadUrl: 'https://r2/put',
        expiresIn: 120,
      });
      expect(storage.generateChatVoiceUploadKey).toHaveBeenCalledWith(ME);
      expect(storage.getPresignedUploadUrl).toHaveBeenCalledWith(UPLOAD, 'audio/mp4', 120);
    });
  });

  describe('acquire', () => {
    it('returns null for a text message and touches no storage', async () => {
      const { service, storage } = setup();
      await expect(
        service.acquire(ME, { conversationId: CONV, content: 'hi' })
      ).resolves.toBeNull();
      expect(storage.getObjectSize).not.toHaveBeenCalled();
    });

    it('checks the upload, copies it to a fresh chat/ key and checks the copy', async () => {
      const { service, storage } = setup();
      await expect(service.acquire(ME, voiceDto())).resolves.toEqual({
        voiceKey: FINAL,
        voiceDurationSec: 12,
        uploadKey: UPLOAD,
      });
      expect(storage.getObjectSize.mock.calls).toEqual([[UPLOAD], [FINAL]]);
      expect(storage.copyObject).toHaveBeenCalledWith(UPLOAD, FINAL);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('accepts the bounds 1 s, 60 s and exactly 2 MB', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(2 * MB);
      await expect(service.acquire(ME, voiceDto({ voiceDurationSec: 1 }))).resolves.toBeTruthy();
      storage.generateChatVoiceKey.mockReturnValue(FINAL.replace('bbbbbbbb', 'cccccccc'));
      await expect(
        service.acquire(
          ME,
          voiceDto({ voiceKey: UPLOAD.replace('aaaaaaaa', 'dddddddd'), voiceDurationSec: 60 })
        )
      ).resolves.toBeTruthy();
    });

    it.each([
      ['no key', { voiceKey: undefined }],
      ['no duration', { voiceDurationSec: undefined }],
      ['0 seconds', { voiceDurationSec: 0 }],
      ['61 seconds', { voiceDurationSec: 61 }],
      ['a fractional duration', { voiceDurationSec: 1.5 }],
      ['a malformed key', { voiceKey: 'voice/x/chat-upload/y.m4a' }],
      ['a final chat/ key (not an upload)', { voiceKey: FINAL }],
      ['a key outside chat-upload/', { voiceKey: `voice/${ME}/prompt.m4a` }],
      [
        'a key of another user',
        { voiceKey: `voice/${OTHER}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a` },
      ],
    ])('refuses %s with VOICE_INVALID', async (_name, over) => {
      const { service, storage } = setup();
      await expect(service.acquire(ME, voiceDto(over))).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_INVALID' },
      });
      expect(storage.getObjectSize).not.toHaveBeenCalled();
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('refuses voice fields on a message that is not a voice note', async () => {
      const { service } = setup();
      await expect(
        service.acquire(ME, { conversationId: CONV, content: 'x', voiceKey: UPLOAD })
      ).rejects.toMatchObject({ response: { code: 'VOICE_INVALID' } });
    });

    it('refuses an upload that does not exist or is empty with VOICE_NOT_FOUND', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValueOnce(null);
      await expect(service.acquire(ME, voiceDto())).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_NOT_FOUND' },
      });
      storage.getObjectSize.mockResolvedValueOnce(0);
      await expect(service.acquire(ME, voiceDto())).rejects.toMatchObject({
        response: { code: 'VOICE_NOT_FOUND' },
      });
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('refuses an upload over 2 MB with VOICE_TOO_LARGE without copying it', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValue(2 * MB + 1);
      await expect(service.acquire(ME, voiceDto())).rejects.toMatchObject({
        status: 400,
        response: { code: 'VOICE_TOO_LARGE' },
      });
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('deletes the copy and refuses when the copy is over 2 MB (swapped after the first check)', async () => {
      const { service, storage } = setup();
      storage.getObjectSize.mockResolvedValueOnce(1000).mockResolvedValueOnce(3 * MB);
      await expect(service.acquire(ME, voiceDto())).rejects.toMatchObject({
        response: { code: 'VOICE_TOO_LARGE' },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith(FINAL);
    });

    it('deletes the copy when the copy step fails halfway and frees the claim for a retry', async () => {
      const { service, storage } = setup();
      storage.copyObject.mockRejectedValueOnce(new Error('r2 down'));
      await expect(service.acquire(ME, voiceDto())).rejects.toThrow('r2 down');
      await expect(service.acquire(ME, voiceDto())).resolves.toBeTruthy();
    });

    it('lets exactly one of two concurrent acquires of the same upload win', async () => {
      const { service } = setup();
      const results = await Promise.allSettled([
        service.acquire(ME, voiceDto()),
        service.acquire(ME, voiceDto()),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({
        status: 400,
        response: { code: 'VOICE_ALREADY_USED' },
      });
    });
  });

  describe('complete / abort', () => {
    const voice = { voiceKey: FINAL, voiceDurationSec: 12, uploadKey: UPLOAD };

    it('complete deletes the upload, and a failing delete does not throw', async () => {
      const { service, storage } = setup();
      await service.complete(voice);
      expect(storage.deleteObject).toHaveBeenCalledWith(UPLOAD);

      storage.deleteObject.mockRejectedValue(new Error('r2 down'));
      await expect(service.complete(voice)).resolves.toBeUndefined();
    });

    it('abort deletes the copy (not the upload) and releases the claim', async () => {
      const { service, storage } = setup();
      await service.acquire(ME, voiceDto());
      await service.abort(voice);
      expect(storage.deleteObject).toHaveBeenCalledWith(FINAL);
      expect(storage.deleteObject).not.toHaveBeenCalledWith(UPLOAD);
      await expect(service.acquire(ME, voiceDto())).resolves.toBeTruthy();
    });
  });

  describe('withPlayback', () => {
    const base = { id: 'm1', content: VOICE_FALLBACK_TEXT } as never;

    it('adds a 1 h presigned GET url and the duration to a voice message', async () => {
      const { service, storage } = setup();
      const result = await service.withPlayback(base, { voiceKey: FINAL, voiceDurationSec: 12 });
      expect(result).toMatchObject({ voiceUrl: 'https://r2/get?sig=1', voiceDurationSec: 12 });
      expect(storage.getPresignedDownloadUrl).toHaveBeenCalledWith(FINAL, 3600);
    });

    it('leaves a text message untouched (same object, no url)', async () => {
      const { service, storage } = setup();
      const result = await service.withPlayback(base, { voiceKey: null });
      expect(result).toBe(base);
      expect(storage.getPresignedDownloadUrl).not.toHaveBeenCalled();
    });
  });
});
