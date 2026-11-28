/**
 * Copy for keyed system messages (close kindly, date planner). The server's `content` is only
 * an English fallback written from the sender's side, so the UI builds its own text from the
 * key, the sender (the person who acted) and, for a cancelled date, the reason.
 */

import { CLOSE_MESSAGE_KEYS, type Message } from '../../api/chat';
import { cancelReasonLabel } from '../dates/dateCopy';

export interface SystemCopy {
  title: string;
  body?: string;
}

type CopyBuilder = (who: { mine: boolean; name: string }, message: Message) => SystemCopy;

const DATE_COPY: Readonly<Record<string, CopyBuilder>> = {
  date_proposed: ({ mine, name }) => ({
    title: mine ? 'You suggested a date' : `${name} suggested a date`,
  }),
  date_confirmed: ({ mine, name }) => ({
    title: mine ? 'You said yes. It is a date!' : `${name} said yes. It is a date!`,
  }),
  date_declined: ({ mine, name }) => ({
    title: mine ? 'You passed on this date' : `${name} cannot make this date`,
  }),
  date_cancelled: ({ mine, name }, message) => ({
    title: mine ? 'You cancelled the date' : `${name} cancelled the date`,
    body: cancelReasonLabel(message.systemReason),
  }),
};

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
      title: mine ? 'You closed this chat kindly' : `${otherName} closed this chat kindly`,
      body: close.message,
    };
  }
  const build = DATE_COPY[key];
  // An unknown (newer) key: its English fallback is still better than nothing.
  return build ? build({ mine, name: otherName }, message) : { title: message.content };
}
