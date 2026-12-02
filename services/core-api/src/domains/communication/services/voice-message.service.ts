/**
 * Chat voice messages (T-121 D3)
 *
 * Private storage, copy on send:
 * - The client uploads to a presigned PUT (120 s) at `voice/{senderId}/chat-upload/{uuid}.m4a`.
 *   That object stays writable for the life of the URL, so nothing ever references it.
 * - On send the server checks it (exists, <= 2 MB), copies it to a fresh, never-presigned
 *   `voice/{senderId}/chat/{uuid}.m4a`, checks the copy again, stores the COPY's key on the message
 *   and deletes the upload. After that the sender can no longer swap or grow the audio.
 * - Both prefixes sit under `voice/{userId}/`, which the account purge removes. Ops can add a
 *   1-day lifecycle rule on `chat-upload/` for uploads that were never sent.
 * - The recipient plays the copy through a presigned GET (1 h). No public URL ever exists.
 *
 * One upload backs one message: a short claim on the upload key (RecordStore: Redis, in-memory
 * without Redis) lets exactly one concurrent send proceed; once the upload is deleted a later
 * send finds nothing.
 *
 * @module Communication/Chat
 */

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { StorageService } from '../../../common/storage/storage.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import {
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  MIN_VOICE_SECONDS,
  MessageResponseDto,
  SendMessageDto,
  VOICE_KEY_PATTERN,
  VoiceUploadResponseDto,
} from '../dto';

export const VOICE_INVALID = 'VOICE_INVALID';
export const VOICE_NOT_FOUND = 'VOICE_NOT_FOUND';
export const VOICE_TOO_LARGE = 'VOICE_TOO_LARGE';
export const VOICE_ALREADY_USED = 'VOICE_ALREADY_USED';

/** Stored as `content` of a voice message (clients render the player, this is the fallback). */
export const VOICE_FALLBACK_TEXT = 'Voice message';
export const VOICE_UPLOAD_CONTENT_TYPE = 'audio/mp4';
export const VOICE_UPLOAD_TTL_SECONDS = 120;
export const VOICE_PLAYBACK_TTL_SECONDS = 3600;
/** Longer than the upload URL plus a send: the claim outlives any usable upload. */
const VOICE_CLAIM_TTL_MS = 5 * 60 * 1000;

export function voiceRefusal(message: string, code: string): BadRequestException {
  return new BadRequestException({ statusCode: 400, error: 'Bad Request', message, code });
}

/** A checked, copied recording: `voiceKey` is the final key to store on the message. */
export interface AcquiredVoice {
  voiceKey: string;
  voiceDurationSec: number;
  uploadKey: string;
}

@Injectable()
export class VoiceMessageService {
  private readonly logger = new Logger(VoiceMessageService.name);

  constructor(
    private readonly storage: StorageService,
    private readonly records: RecordStoreService
  ) {}

  /** Presigned PUT for a new recording of the user. */
  async createUpload(userId: string): Promise<VoiceUploadResponseDto> {
    const voiceKey = this.storage.generateChatVoiceUploadKey(userId);
    const { url, expiresIn } = await this.storage.getPresignedUploadUrl(
      voiceKey,
      VOICE_UPLOAD_CONTENT_TYPE,
      VOICE_UPLOAD_TTL_SECONDS
    );
    return { voiceKey, uploadUrl: url, expiresIn };
  }

  /**
   * Checks a send request and, for a voice message, claims the upload and copies it to its final
   * key. Returns null for a text message. Call {@link complete} once the message row exists, or
   * {@link abort} when storing it failed.
   * Voice fields without `isVoiceNote`, and `isVoiceNote` without both fields, are refused.
   */
  async acquire(senderId: string, dto: SendMessageDto): Promise<AcquiredVoice | null> {
    const hasVoiceFields = dto.voiceKey !== undefined || dto.voiceDurationSec !== undefined;
    if (dto.isVoiceNote !== true) {
      if (hasVoiceFields) {
        throw voiceRefusal('Voice fields need isVoiceNote', VOICE_INVALID);
      }
      return null;
    }

    const { voiceKey: uploadKey, voiceDurationSec } = dto;
    if (!uploadKey || voiceDurationSec === undefined) {
      throw voiceRefusal('A voice message needs voiceKey and voiceDurationSec', VOICE_INVALID);
    }
    if (
      !Number.isInteger(voiceDurationSec) ||
      voiceDurationSec < MIN_VOICE_SECONDS ||
      voiceDurationSec > MAX_VOICE_SECONDS
    ) {
      throw voiceRefusal('Voice messages last 1 to 60 seconds', VOICE_INVALID);
    }
    if (
      !VOICE_KEY_PATTERN.test(uploadKey) ||
      uploadKey.split('/')[1]?.toLowerCase() !== senderId.toLowerCase()
    ) {
      throw voiceRefusal('Invalid voice key', VOICE_INVALID);
    }

    const claimKey = `chat-voice-claim:${uploadKey}`;
    if (!(await this.records.claimOnce(claimKey, VOICE_CLAIM_TTL_MS))) {
      throw voiceRefusal('This recording was already sent', VOICE_ALREADY_USED);
    }

    let copyKey: string | null = null;
    try {
      await this.assertSize(uploadKey);
      copyKey = this.storage.generateChatVoiceKey(senderId);
      await this.storage.copyObject(uploadKey, copyKey);
      await this.assertSize(copyKey);
      return { voiceKey: copyKey, voiceDurationSec, uploadKey };
    } catch (error) {
      if (copyKey) await this.deleteQuietly(copyKey);
      // Nothing was stored: free the claim so a retry (e.g. after the upload finished) can work
      await this.records.delete(claimKey);
      throw error;
    }
  }

  /** The message exists: remove the (client-writable) upload. Best effort. */
  async complete(voice: AcquiredVoice): Promise<void> {
    await this.deleteQuietly(voice.uploadKey);
  }

  /** The message was not stored: remove the copy and let the upload be sent again. */
  async abort(voice: AcquiredVoice): Promise<void> {
    await this.deleteQuietly(voice.voiceKey);
    await this.records.delete(`chat-voice-claim:${voice.uploadKey}`);
  }

  /** Object must exist, be non-empty and at most 2 MB. */
  private async assertSize(key: string): Promise<void> {
    const size = await this.storage.getObjectSize(key);
    if (size === null || size <= 0) {
      throw voiceRefusal('The recording was not uploaded', VOICE_NOT_FOUND);
    }
    if (size > MAX_VOICE_BYTES) {
      throw voiceRefusal('The recording is larger than 2 MB', VOICE_TOO_LARGE);
    }
  }

  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch (error) {
      // No key in the log: keys embed user ids
      this.logger.warn(`Voice object cleanup failed: ${(error as Error)?.name ?? 'error'}`);
    }
  }

  /** Adds the playback URL and duration of a voice message to its response. */
  async withPlayback(
    response: MessageResponseDto,
    message: { voiceKey?: string | null; voiceDurationSec?: number | null }
  ): Promise<MessageResponseDto> {
    if (!message.voiceKey) return response;
    const voiceUrl = await this.storage.getPresignedDownloadUrl(
      message.voiceKey,
      VOICE_PLAYBACK_TTL_SECONDS
    );
    return {
      ...response,
      voiceUrl,
      ...(message.voiceDurationSec != null ? { voiceDurationSec: message.voiceDurationSec } : {}),
    };
  }
}
