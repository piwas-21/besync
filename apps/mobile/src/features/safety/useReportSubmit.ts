import { useCallback, useRef, useState } from 'react';
import { getSafetyErrorMessage, safetyApi, type ReportReason } from '../../api/safety';
import { t } from '../../i18n';
import { track } from '../../services/analytics';

export interface ReportSubmit {
  submitting: boolean;
  /** The message of the last failed attempt (429 gives the limit text); null when none. */
  error: string | null;
  /** Send the report. Resolves true when the server accepted it. A call while one runs does nothing. */
  submit(reason: ReportReason, note: string): Promise<boolean>;
  /** A new opening of the sheet: forgets any request still running, so its outcome never shows here. */
  reset(): void;
  /** Hides the last error in the same opening (a new reason was chosen); a request still running stays locked. */
  clearError(): void;
}

/**
 * One report request at a time per opening of the sheet. The reported user is always `userId` and
 * `conversationId` is only passed when the sheet was opened from a chat. The server also blocks the
 * reported user. A request from an earlier opening still resolves (true or false) for its caller, but
 * its spinner and error never show in a later opening, and it never blocks that opening's own send.
 */
export function useReportSubmit(userId: string, conversationId?: string): ReportSubmit {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  /** Bumped by `reset`: a request started before belongs to an earlier opening. */
  const opening = useRef(0);

  const submit = useCallback(
    async (reason: ReportReason, note: string) => {
      if (inFlight.current) return false;
      const mine = opening.current;
      inFlight.current = true;
      setSubmitting(true);
      setError(null);
      try {
        await safetyApi.reportUser({
          reportedUserId: userId,
          reason,
          description: note.trim() || undefined,
          conversationId,
        });
        track('report_submitted');
        return true;
      } catch (err) {
        if (mine === opening.current) setError(getSafetyErrorMessage(err, t('safety.details.failed')));
        return false;
      } finally {
        if (mine === opening.current) {
          inFlight.current = false;
          setSubmitting(false);
        }
      }
    },
    [userId, conversationId],
  );

  const reset = useCallback(() => {
    opening.current += 1;
    inFlight.current = false;
    setSubmitting(false);
    setError(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { submitting, error, submit, reset, clearError };
}
