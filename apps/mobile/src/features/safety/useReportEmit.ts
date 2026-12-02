import { useCallback, useEffect, useRef } from 'react';
import { emitUserBlocked } from '../../services/safetyEvents';

/**
 * Tells the rest of the app exactly once that a reported person is now hidden (T-227).
 *
 * While the done step shows, the event waits, so a card behind the sheet is never swapped too early.
 * When the sheet closes from outside or unmounts (navigation, tab teardown) with an event waiting, or
 * a report request resolves after the sheet is gone, the event is sent for the person the report was
 * sent for.
 */
export function useReportEmit(visible: boolean) {
  /** A report went through but the rest of the app was not told yet (the done step still shows). */
  const pending = useRef<string | null>(null);
  /** Whether the sheet is still mounted and open when a report request resolves. */
  const live = useRef(true);
  live.current = visible;

  useEffect(() => {
    if (visible || !pending.current) return;
    emitUserBlocked(pending.current);
    pending.current = null;
  }, [visible]);

  useEffect(
    () => () => {
      live.current = false;
      if (pending.current) emitUserBlocked(pending.current);
      pending.current = null;
    },
    [],
  );

  /** A report for `userId` went through. True: show the done step (the event waits for it). */
  const reported = useCallback((userId: string): boolean => {
    if (!live.current) {
      emitUserBlocked(userId);
      return false;
    }
    pending.current = userId;
    return true;
  }, []);

  /** The done step was dismissed: send the event now. */
  const emitNow = useCallback((userId: string) => {
    pending.current = null;
    emitUserBlocked(userId);
  }, []);

  return { reported, emitNow };
}
