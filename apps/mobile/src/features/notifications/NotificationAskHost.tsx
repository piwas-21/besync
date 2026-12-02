import { useEffect } from 'react';
import { useNotifications } from '../../hooks/useNotifications';
import { subscribeEngagement } from './engagement';

/**
 * Mounted once inside the signed-in app. After the person's first like or a match it shows the one-time,
 * benefit-first notification ask (never at app start, never during onboarding). Renders nothing.
 */
export function NotificationAskHost(): null {
  const { askInContext } = useNotifications();
  useEffect(() => subscribeEngagement(() => void askInContext()), [askInContext]);
  return null;
}
