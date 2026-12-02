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
  reset(): void;
}

/**
 * One report request at a time. The reported user is always `userId` and `conversationId` is only
 * passed when the sheet was opened from a chat. The server also blocks the reported user.
 */
export function useReportSubmit(userId: string, conversationId?: string): ReportSubmit {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = useCallback(
    async (reason: ReportReason, note: string) => {
      if (inFlight.current) return false;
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
        setError(getSafetyErrorMessage(err, t('safety.details.failed')));
        return false;
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
    },
    [userId, conversationId],
  );

  const reset = useCallback(() => {
    setSubmitting(false);
    setError(null);
  }, []);

  return { submitting, error, submit, reset };
}
