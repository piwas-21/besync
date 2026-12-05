import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCoachFeedback, saveCoachVote } from './coachFeedbackStore';
import type { CoachFeedback, CoachVote } from './coachingModel';

export interface CoachFeedbackState {
  /** Null until storage has been read (the card stays hidden meanwhile). */
  feedback: CoachFeedback | null;
  vote: (stepId: string, vote: CoachVote) => void;
}

/** The coaching votes of one account, read once and kept up to date when the person votes. */
export function useCoachFeedback(userId: string | undefined): CoachFeedbackState {
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const latest = useRef<CoachFeedback | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    latest.current = null;
    setFeedback(null);
    if (!userId) return undefined;
    void loadCoachFeedback(userId).then((loaded) => {
      if (!mounted.current) return;
      latest.current = loaded;
      setFeedback(loaded);
    });
    return () => {
      mounted.current = false;
    };
  }, [userId]);

  const vote = useCallback(
    (stepId: string, value: CoachVote) => {
      const previous = latest.current;
      if (!userId || !previous) return;
      const next = { ...previous, [stepId]: value };
      latest.current = next;
      setFeedback(next);
      void saveCoachVote(userId, previous, stepId, value);
    },
    [userId],
  );

  return { feedback, vote };
}
