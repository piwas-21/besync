/**
 * Chat voice message limits and upload DTOs (T-121)
 *
 * @module Communication/Chat
 */

import { IsInt, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/** Chat voice message limits (T-121 D3). */
export const MIN_VOICE_SECONDS = 1;
export const MAX_VOICE_SECONDS = 60;
export const MAX_VOICE_BYTES = 2 * 1024 * 1024;
export const VOICE_KEY_PATTERN =
  /^voice\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/chat-upload\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$/i;

/** Body of POST /chat/conversations/:conversationId/voice-upload. */
export class VoiceUploadDto {
  @ApiProperty({
    description:
      'Sanity check only (1-60). The duration that counts is the voiceDurationSec sent with the message.',
  })
  @IsInt()
  @Min(MIN_VOICE_SECONDS)
  @Max(MAX_VOICE_SECONDS)
  durationSec!: number;
}

/** Response of the voice upload request: PUT the file to uploadUrl, then send voiceKey. */
export class VoiceUploadResponseDto {
  voiceKey!: string;
  uploadUrl!: string;
  expiresIn!: number;
}
