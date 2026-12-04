import { useRef, useState } from 'react';
import { errorMessage } from './premiumText';

/**
 * One action at a time: while an action runs, the screen is busy and a second call is ignored.
 * Clears the old message/error first, shows `success` when the action returns, or its error.
 */
export function useBusyGuard() {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const guard = async (action: () => Promise<void>, success?: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      if (success) setMessage(success);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return { busy, busyRef, message, error, setMessage, setError, guard };
}
