/**
 * Copy for keyed system messages (close kindly, date planner). The server's `content` is only
 * an English fallback written from the sender's side, so the UI builds its own text from the
 * key, the sender (the person who acted) and, for a cancelled date, the reason.
 */

import { CLOSE_MESSAGE_KEYS, type CloseMessageKey, type Message } from '../../api/chat';
import { t, type TranslationKey } from '../../i18n';
import { cancelReasonLabel } from '../dates/dateCopy';

export interface SystemCopy {
  title: string;
  body?: string;
}

type CopyBuilder = (who: { mine: boolean; name: string }, message: Message) => SystemCopy;

/** One title per key and side: the first key when I acted, the second when the other person did. */
const DATE_TITLES: Readonly<Record<string, readonly [TranslationKey, TranslationKey]>> = {
  date_proposed: ['chat.system.dateProposedMine', 'chat.system.dateProposedTheirs'],
  date_confirmed: ['chat.system.dateConfirmedMine', 'chat.system.dateConfirmedTheirs'],
  date_declined: ['chat.system.dateDeclinedMine', 'chat.system.dateDeclinedTheirs'],
  date_cancelled: ['chat.system.dateCancelledMine', 'chat.system.dateCancelledTheirs'],
};

const dateCopy =
  (titles: readonly [TranslationKey, TranslationKey]): CopyBuilder =>
  ({ mine, name }) => ({ title: t(mine ? titles[0] : titles[1], { name }) });

const DATE_COPY: Readonly<Record<string, CopyBuilder>> = {
  date_proposed: dateCopy(DATE_TITLES.date_proposed),
  date_confirmed: dateCopy(DATE_TITLES.date_confirmed),
  date_declined: dateCopy(DATE_TITLES.date_declined),
  date_cancelled: (who, message) => ({
    ...dateCopy(DATE_TITLES.date_cancelled)(who, message),
    body: cancelReasonLabel(message.systemReason),
  }),
};

/** The goodbye text of each close key in the app language (the api list is the English fallback). */
const CLOSE_MESSAGE_COPY: Readonly<Record<CloseMessageKey, { label: TranslationKey; message: TranslationKey }>> = {
  thanks_not_a_match: { label: 'chat.close.thanksNotAMatch.label', message: 'chat.close.thanksNotAMatch.message' },
  not_ready: { label: 'chat.close.notReady.label', message: 'chat.close.notReady.message' },
  met_someone: { label: 'chat.close.metSomeone.label', message: 'chat.close.metSomeone.message' },
};

export const closeMessageLabel = (key: CloseMessageKey): string => t(CLOSE_MESSAGE_COPY[key].label);
export const closeMessageText = (key: CloseMessageKey): string => t(CLOSE_MESSAGE_COPY[key].message);

/** The copy for a system message, or null for a normal message. */
export function systemMessageCopy(
  message: Message,
  mine: boolean,
  otherName: string
): SystemCopy | null {
  const key = message.systemKey;
  if (!key) return null;
  const close = CLOSE_MESSAGE_KEYS.find((k) => k.key === key);
  if (close) {
    return {
      title: mine ? t('chat.system.closedMine') : t('chat.system.closedTheirs', { name: otherName }),
      body: closeMessageText(close.key),
    };
  }
  const build = DATE_COPY[key];
  // An unknown (newer) key: its English fallback is still better than nothing.
  return build ? build({ mine, name: otherName }, message) : { title: message.content };
}
