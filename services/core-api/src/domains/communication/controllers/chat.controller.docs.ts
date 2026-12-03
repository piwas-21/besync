/**
 * Swagger decorator bundles of the chat controller (documentation only: no routes, guards or pipes).
 *
 * @module Communication/Chat
 */

import { applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import type { UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

/** Voice upload URLs per user: 30 per 10 minutes (400/404 refused requests do not count). */
export const VOICE_UPLOAD_RATE_LIMIT: UserRateLimitOptions = {
  name: 'chat-voice-upload',
  limit: 30,
  ttl: 10 * 60 * 1000,
};

const conversationIdParam = () =>
  ApiParam({ name: 'conversationId', description: 'Conversation UUID' });

export const DocGetConversations = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get user conversations' }),
    ApiResponse({
      status: 200,
      description: 'Conversations; participants are { id, name, photoUrl } objects',
    })
  );

export const DocGetYourTurn = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'How many conversations wait for the user, and the cap (likes and Sync Signals stop at it)',
    }),
    ApiResponse({ status: 200, description: '{ yourTurnCount, yourTurnCap }' })
  );

export const DocGetSettings = () =>
  applyDecorators(
    ApiOperation({ summary: 'Chat settings of the user' }),
    ApiResponse({ status: 200, description: '{ readReceipts }' })
  );

export const DocUpdateSettings = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Change chat settings: readReceipts off means you neither send nor see receipts',
    }),
    ApiResponse({ status: 200, description: '{ readReceipts }' })
  );

export const DocCreateVoiceUpload = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Presigned PUT (audio/mp4, 5 min) for a voice message; then send it with voiceKey and voiceDurationSec',
    }),
    conversationIdParam(),
    ApiResponse({ status: 200, description: '{ voiceKey, uploadUrl, expiresIn }' }),
    ApiResponse({ status: 403, description: 'Not a participant, or conversation not available' }),
    ApiResponse({ status: 409, description: 'CONVERSATION_CLOSED' })
  );

export const DocGetMessages = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get messages in a conversation (newest first, keyset pagination)',
    }),
    conversationIdParam(),
    ApiResponse({ status: 200, description: 'List of messages' })
  );

export const DocCloseConversation = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Close a conversation kindly: one final fixed message, then closed for both (no block)',
    }),
    conversationIdParam(),
    ApiResponse({ status: 200, description: '{ conversationId, closedBy, message }' }),
    ApiResponse({ status: 404, description: 'Unknown, foreign or already closed conversation' })
  );

export const DocCreateConversation = () =>
  applyDecorators(
    ApiOperation({ summary: 'Create conversation for a match (participants only)' }),
    ApiParam({ name: 'matchId', description: 'Match UUID' }),
    ApiResponse({ status: 201, description: 'Conversation created' }),
    ApiResponse({ status: 403, description: 'Not a participant, or match not active' })
  );
