import { useCallback, useEffect, useRef } from 'react';
import { emitUserBlocked } from '../../services/safetyEvents';

/**
 * Tells the rest of the app exactly once that a reported person is now hidden (T-227).
 *
 * While the done step shows, the event waits, so a card behind the sheet is never swapped too early.
 * When the sheet closes from outside or unmounts (navigation, tab teardown) with an event waiting, or
 * a report request resolves after the sheet it was sent from is gone, the event is sent for the person
 * the report was sent for.
 *
 * Every time the sheet opens a new session starts: a request from an earlier session (the sheet was
 * closed and reopened, maybe for someone else) never moves the current sheet to its done step.
 */
export function useReportEmit(visible: boolean) {
  /** A report went through but the rest of the app was not told yet (the done step still shows). */
  const pending = useRef<string | null>(null);
  /** Counts the times the sheet opened; a report belongs to the session it was sent from. */
  const session = useRef(0);
  const wasVisible = useRef(false);
  if (visible && !wasVisible.current) session.current += 1;
  wasVisible.current = visible;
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

  /** The session a report is sent from: pass it back to `reported` when the request resolves. */
  const currentSession = useCallback(() => session.current, []);

  /**
   * A report for `userId`, sent in `sentIn`, went through. True: show the done step (the event waits
   * for it). False: that sheet session is over, so the event is sent now.
   */
  const reported = useCallback((userId: string, sentIn: number): boolean => {
    if (!live.current || sentIn !== session.current) {
      emitUserBlocked(userId);
      return false;
    }
    pending.current = userId;
    return true;
  }, []);

  /** The done step was dismissed: send the waiting event, for the person the report was sent for. */
  const emitNow = useCallback(() => {
    const userId = pending.current;
    pending.current = null;
    if (userId) emitUserBlocked(userId);
  }, []);

  return { currentSession, reported, emitNow };
}
