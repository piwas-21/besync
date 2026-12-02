import { useCallback, useState } from 'react';
import type { ReportReason } from '../../api/safety';

export type SafetyStep = 'menu' | 'reason' | 'details' | 'done' | 'blockConfirm';
/** The steps the sheet can open at. */
export type SafetyEntry = 'menu' | 'reason' | 'blockConfirm';

interface FlowState {
  /** The steps visited, last = current. Back pops; with one left, Back closes the sheet. */
  stack: readonly SafetyStep[];
  reason: ReportReason | null;
  note: string;
}

const initialState = (entry: SafetyEntry): FlowState => ({ stack: [entry], reason: null, note: '' });

export interface SafetyFlow {
  step: SafetyStep;
  reason: ReportReason | null;
  note: string;
  /** True when Back has a previous step to return to (otherwise it should close the sheet). */
  canGoBack: boolean;
  go(step: SafetyStep): void;
  /** Pop one step. */
  back(): void;
  chooseReason(reason: ReportReason): void;
  setNote(note: string): void;
}

/**
 * The state machine of SafetySheet: which step is showing, the chosen reason and the note.
 * Every time the sheet opens (visible false to true) it starts again at `entry`; the reset happens
 * while rendering so the first frame is already the right step.
 */
export function useSafetyFlow(visible: boolean, entry: SafetyEntry): SafetyFlow {
  const [state, setState] = useState<FlowState>(() => initialState(entry));
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setState(initialState(entry));
  }

  const go = useCallback((step: SafetyStep) => setState((s) => ({ ...s, stack: [...s.stack, step] })), []);
  const back = useCallback(
    () => setState((s) => (s.stack.length > 1 ? { ...s, stack: s.stack.slice(0, -1) } : s)),
    [],
  );
  const chooseReason = useCallback(
    (reason: ReportReason) => setState((s) => ({ ...s, reason, stack: [...s.stack, 'details'] })),
    [],
  );
  const setNote = useCallback((note: string) => setState((s) => ({ ...s, note })), []);

  return {
    step: state.stack[state.stack.length - 1],
    reason: state.reason,
    note: state.note,
    canGoBack: state.stack.length > 1,
    go,
    back,
    chooseReason,
    setNote,
  };
}
