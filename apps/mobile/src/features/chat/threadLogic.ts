/**
 * Pure rules of the chat thread: whose turn it is, when to offer starters and the
 * "Ready to meet?" card, and the opening-context wording.
 */

import type { Message } from '../../api/chat';
import type { DatePlan } from '../../api/datePlan';
import type { OpeningContext, LikeTargetType } from '../../api/discover';
import { t, type TranslationKey } from '../../i18n';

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


type OpeningKind = LikeTargetType | 'profile';

const OPENING_MINE: Readonly<Record<OpeningKind, TranslationKey>> = {
  photo: 'chat.opening.mine.photo',
  prompt: 'chat.opening.mine.answer',
  voice: 'chat.opening.mine.voice',
  profile: 'chat.opening.mine.profile',
};

const OPENING_THEIRS: Readonly<Record<OpeningKind, TranslationKey>> = {
  photo: 'chat.opening.theirs.photo',
  prompt: 'chat.opening.theirs.answer',
  voice: 'chat.opening.theirs.voice',
  profile: 'chat.opening.theirs.profile',
};

export interface OpeningCopy {
  title: string;
  noteLabel?: string;
}

export function openingCopy(ctx: OpeningContext, me: string | undefined, otherName: string): OpeningCopy {
  const fromMe = !!me && ctx.fromUserId === me;
  if (ctx.source === 'signal') {
    const signalNote = fromMe ? 'chat.opening.signalNoteMine' : 'chat.opening.signalNoteTheirs';
    return {
      title: t(fromMe ? 'chat.opening.signalMine' : 'chat.opening.signalTheirs', { name: otherName }),
      noteLabel: ctx.note ? t(signalNote, { name: otherName }) : undefined,
    };
  }
  const kind = ctx.target?.type ?? 'profile';
  const title = fromMe ? OPENING_MINE[kind] : OPENING_THEIRS[kind];
  const noteText = (): string =>
    fromMe ? t('chat.opening.noteMine') : t('chat.opening.noteTheirs', { name: otherName });
  return {
    title: t(title, { name: otherName }),
    noteLabel: ctx.note ? noteText() : undefined,
  };
}

const STARTERS_FROM_ME: Readonly<Record<OpeningKind, TranslationKey>> = {
  photo: 'chat.starter.mine.photo',
  prompt: 'chat.starter.mine.prompt',
  voice: 'chat.starter.mine.voice',
  profile: 'chat.starter.mine.profile',
};

const STARTERS_TO_ME: Readonly<Record<OpeningKind, TranslationKey>> = {
  photo: 'chat.starter.theirs.photo',
  prompt: 'chat.starter.theirs.prompt',
  voice: 'chat.starter.theirs.voice',
  profile: 'chat.starter.theirs.profile',
};

/** Conversation openers built from what started the match (target and note). */
export function buildStarters(ctx: OpeningContext | undefined, me: string | undefined): string[] {
  if (!ctx) return [];
  const fromMe = !!me && ctx.fromUserId === me;
  const kind = ctx.target?.type ?? 'profile';
  // A Sync Signal someone sent me is thanked as a signal, not as a like (T-225).
  const starterKeys = fromMe ? STARTERS_FROM_ME : STARTERS_TO_ME;
  const first = ctx.source === 'signal' && !fromMe ? t('chat.starter.signalTheirs') : t(starterKeys[kind]);
  const noteKey = fromMe ? 'chat.starter.noteMine' : 'chat.starter.noteTheirs';
  const aboutNote = ctx.note ? t(noteKey) : null;
  return aboutNote ? [first, aboutNote] : [first];
}
