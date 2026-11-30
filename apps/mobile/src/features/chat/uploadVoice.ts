/**
 * Uploads a recorded voice message: asks the API for a private upload slot, then PUTs the file
 * to the presigned URL. The caller then sends the chat message with the returned key.
 */

import { chatApi, VOICE_CONTENT_TYPE } from '../../api/chat';

export interface UploadedVoice {
  voiceKey: string;
  durationSec: number;
}

/** The PUT to storage did not succeed (the presigned URL may have expired). */
export class VoiceUploadError extends Error {
  constructor(readonly status?: number) {
    super('Voice upload failed');
    this.name = 'VoiceUploadError';
  }
}

export async function uploadVoiceNote(
  conversationId: string,
  fileUri: string,
  durationSec: number
): Promise<UploadedVoice> {
  const slot = await chatApi.requestVoiceUpload(conversationId, durationSec);
  const file = await (await fetch(fileUri)).blob();
  const put = await fetch(slot.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': VOICE_CONTENT_TYPE },
    body: file,
  });
  if (!put.ok) throw new VoiceUploadError(put.status);
  return { voiceKey: slot.voiceKey, durationSec };
}
