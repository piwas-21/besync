/** Pure parts of the Sync Signals screen: the subtitle under a sender, the day label, the match story. */
import type { OpeningContext } from '../../api/discover';
import type { ReceivedSyncSignal } from '../../api/syncSignal';
import { formatDate, t, type TranslationKey } from '../../i18n';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the signal was sent on, for the line under the name. */
export const subtitleKey = (signal: ReceivedSyncSignal): TranslationKey => {
  if (signal.item?.type === 'photo') return 'syncSignals.onPhoto';
  if (signal.item) return 'syncSignals.onAnswer';
  return 'syncSignals.onProfile';
};

/** "Today", "Yesterday", else a short date: calmer than a full numeric date. */
export const dayLabel = (iso: string, now: Date = new Date()): string => {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY_MS);
  if (days <= 0) return t('syncSignals.today');
  if (days === 1) return t('syncSignals.yesterday');
  return formatDate(iso, { day: 'numeric', month: 'short' });
};

/** The signal is the story of the match, unless the server sent its own opening context. */
export const signalContext = (signal: ReceivedSyncSignal): OpeningContext => ({
  fromUserId: signal.fromUserId,
  note: signal.message,
  target: signal.targetType ? { type: signal.targetType, id: signal.targetId } : null,
  item: signal.item,
  source: 'signal',
});
