/**
 * The onboarding state of one account: the step the person is on and the draft of their answers.
 * It is read from the device when the flow opens (so an app kill resumes where the person left off,
 * never past a required step that is still open) and written back on every change. `finish` stops
 * the writes and removes the saved progress.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clearOnboarding, createLatestWriter, loadOnboarding, saveOnboarding, type SavedOnboarding } from './draftStore';
import { EMPTY_DRAFT, STEPS, firstIncompleteIndex, type OnboardingDraft } from './model';

interface State {
  ready: boolean;
  stepIndex: number;
  draft: OnboardingDraft;
}

const FRESH: State = { ready: false, stepIndex: 0, draft: EMPTY_DRAFT };

export function useOnboardingProgress(userId: string | undefined) {
  const [state, setState] = useState<State>(FRESH);
  const finished = useRef(false);
  const lastWrite = useRef<Promise<void>>(Promise.resolve());

  const writer = useMemo(
    () =>
      createLatestWriter<{ id: string; saved: SavedOnboarding }>(({ id, saved }) =>
        finished.current ? Promise.resolve() : saveOnboarding(id, saved),
      ),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setState({ ...FRESH, ready: true });
      return undefined;
    }
    void loadOnboarding(userId).then((saved) => {
      if (cancelled) return;
      if (!saved) {
        setState({ ...FRESH, ready: true });
        return;
      }
      const savedIndex = STEPS.findIndex((step) => step.key === saved.step);
      // Resume where the person was, but never past a required step that is still open.
      const stepIndex = Math.max(0, Math.min(savedIndex, firstIncompleteIndex(saved.draft)));
      setState({ ready: true, stepIndex, draft: saved.draft });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!state.ready || !userId || finished.current) return;
    lastWrite.current = writer({ id: userId, saved: { step: STEPS[state.stepIndex]!.key, draft: state.draft } });
  }, [state, userId, writer]);

  const patch = useCallback((change: Partial<OnboardingDraft>) => {
    setState((prev) => ({ ...prev, draft: { ...prev.draft, ...change } }));
  }, []);

  const goTo = useCallback((stepIndex: number) => {
    setState((prev) => ({ ...prev, stepIndex: Math.min(STEPS.length - 1, Math.max(0, stepIndex)) }));
  }, []);

  const finish = useCallback(async () => {
    finished.current = true;
    await lastWrite.current;
    if (userId) await clearOnboarding(userId);
  }, [userId]);

  return { ...state, patch, goTo, finish };
}
