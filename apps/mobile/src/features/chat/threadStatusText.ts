import { t } from '../../i18n';
import { blockedReasonText } from './blockedReason';

type ConnectionStatus = 'connecting' | 'online' | 'offline';

/** Why the thread cannot be written to (the server's refusal, or the user's own block); null when it can. */
export function unavailableReasonText(blockedReason: string | null | undefined, safetyBlocked: boolean): string | null {
  if (blockedReason) return blockedReasonText(blockedReason);
  if (safetyBlocked) return t('chat.thread.youBlocked');
  return null;
}

/** The connection banner line; null while online. */
export function connectionStatusText(status: ConnectionStatus): string | null {
  if (status === 'online') return null;
  if (status === 'connecting') return t('chat.thread.connecting');
  return t('chat.thread.offline');
}
