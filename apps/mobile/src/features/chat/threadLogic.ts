/**
 * Pure rules of the chat thread: whose turn it is, when to offer starters and the
 * "Ready to meet?" card, and the opening-context wording.
 */

import type { Message } from '../../api/chat';
import type { DatePlan } from '../../api/datePlan';
import type { OpeningContext, LikeTargetType } from '../../api/discover';

/** Both of you wrote at least this many messages before "Ready to meet?" shows. */
export const READY_TO_MEET_MIN_EACH = 3;

const userMessages = (messages: readonly Message[]): Message[] =>
  messages.filter((m) => !m.systemKey);

/** Newest-first list (as useChatThread keeps it): the other person wrote last. */
export function isMyTurn(messages: readonly Message[], me: string | undefined): boolean {
  const latest = userMessages(messages)[0];
  return !!me && !!latest && latest.senderId !== me;
}

export const hasWritten = (messages: readonly Message[], me: string | undefined): boolean =>
  !!me && userMessages(messages).some((m) => m.senderId === me);

export function isReadyToMeet(messages: readonly Message[], me: string | undefined): boolean {
  if (!me) return false;
  const own = userMessages(messages);
  const mine = own.filter((m) => m.senderId === me).length;
  return mine >= READY_TO_MEET_MIN_EACH && own.length - mine >= READY_TO_MEET_MIN_EACH;
}

/** A plan that still matters in the thread (waiting for an answer or confirmed). */
export const isActivePlan = (plan: DatePlan | null): plan is DatePlan =>
  !!plan && (plan.state === 'PROPOSED' || plan.state === 'CONFIRMED');

const TARGET_NOUN: Readonly<Record<LikeTargetType, string>> = {
  photo: 'photo',
  prompt: 'answer',
  voice: 'voice note',
};

export interface OpeningCopy {
  title: string;
  noteLabel?: string;
}

export function openingCopy(ctx: OpeningContext, me: string | undefined, otherName: string): OpeningCopy {
  const fromMe = !!me && ctx.fromUserId === me;
  const noun = ctx.target ? TARGET_NOUN[ctx.target.type] : 'profile';
  return {
    title: fromMe ? `You liked ${otherName}'s ${noun}` : `${otherName} liked your ${noun}`,
    noteLabel: ctx.note ? (fromMe ? 'Your note' : `${otherName}'s note`) : undefined,
  };
}

const STARTERS_FROM_ME: Readonly<Record<LikeTargetType | 'profile', string>> = {
  photo: 'That photo caught my eye. Where was it taken?',
  prompt: 'I really liked your answer. What is the story behind it?',
  voice: 'I loved hearing your voice note. What made you pick that one?',
  profile: 'Your profile made me curious. What does a good week look like for you?',
};

const STARTERS_TO_ME: Readonly<Record<LikeTargetType | 'profile', string>> = {
  photo: 'Thank you for liking my photo! What caught your eye?',
  prompt: 'Thank you for liking my answer! What made it stand out to you?',
  voice: 'Thank you for listening to my voice note! What did you think?',
  profile: 'Thank you for the like! What made you curious about me?',
};

/** Conversation openers built from what started the match (target and note). */
export function buildStarters(ctx: OpeningContext | undefined, me: string | undefined): string[] {
  if (!ctx) return [];
  const fromMe = !!me && ctx.fromUserId === me;
  const kind = ctx.target?.type ?? 'profile';
  const first = (fromMe ? STARTERS_FROM_ME : STARTERS_TO_ME)[kind];
  const aboutNote = ctx.note
    ? fromMe
      ? 'I meant what I wrote in my note. How has your week been?'
      : 'Your note made me smile. Tell me a bit more?'
    : null;
  return aboutNote ? [first, aboutNote] : [first];
}
