/**
 * Chat voice messages (T-121 D3)
 *
 * Private storage: the client uploads to a presigned PUT under
 * `voice/{senderId}/chat/{uuid}.m4a` (inside the prefix the account purge already removes) and
 * the recipient plays it through a short-lived presigned GET. No public URL ever exists.
 *
 * @module Communication/Chat
 */

import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage/storage.service';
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
export const VOICE_UPLOAD_TTL_SECONDS = 300;
export const VOICE_PLAYBACK_TTL_SECONDS = 3600;

export function voiceRefusal(message: string, code: string): BadRequestException {
  return new BadRequestException({ statusCode: 400, error: 'Bad Request', message, code });
}

export interface ValidatedVoice {
  voiceKey: string;
  voiceDurationSec: number;
}

@Injectable()
export class VoiceMessageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  /** Presigned PUT for a new recording of the user. */
  async createUpload(userId: string): Promise<VoiceUploadResponseDto> {
    const voiceKey = this.storage.generateChatVoiceKey(userId);
    const { url, expiresIn } = await this.storage.getPresignedUploadUrl(
      voiceKey,
      VOICE_UPLOAD_CONTENT_TYPE,
      VOICE_UPLOAD_TTL_SECONDS
    );
    return { voiceKey, uploadUrl: url, expiresIn };
  }

  /**
   * Checks a send request. Returns the voice fields to store, or null for a text message.
   * Voice fields without `isVoiceNote`, and `isVoiceNote` without both fields, are refused.
   */
  async validateForSend(senderId: string, dto: SendMessageDto): Promise<ValidatedVoice | null> {
    const hasVoiceFields = dto.voiceKey !== undefined || dto.voiceDurationSec !== undefined;
    if (dto.isVoiceNote !== true) {
      if (hasVoiceFields) {
        throw voiceRefusal('Voice fields need isVoiceNote', VOICE_INVALID);
      }
      return null;
    }

    const { voiceKey, voiceDurationSec } = dto;
    if (!voiceKey || voiceDurationSec === undefined) {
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
      !VOICE_KEY_PATTERN.test(voiceKey) ||
      voiceKey.split('/')[1]?.toLowerCase() !== senderId.toLowerCase()
    ) {
      throw voiceRefusal('Invalid voice key', VOICE_INVALID);
    }

    const used = await this.prisma.message.findUnique({
      where: { voiceKey },
      select: { id: true },
    });
    if (used) {
      throw voiceRefusal('This recording was already sent', VOICE_ALREADY_USED);
    }

    const size = await this.storage.getObjectSize(voiceKey);
    if (size === null || size <= 0) {
      throw voiceRefusal('The recording was not uploaded', VOICE_NOT_FOUND);
    }
    if (size > MAX_VOICE_BYTES) {
      throw voiceRefusal('The recording is larger than 2 MB', VOICE_TOO_LARGE);
    }
    return { voiceKey, voiceDurationSec };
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
