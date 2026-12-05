import { PREFER_NOT_TO_SAY, type SensitiveField } from '../types';

/**
 * The consent flow of religion and politics (GDPR art. 9), as pure state. The only way to get a
 * request out of it is the explicit `agree` action on the consent step (PUT) or `confirmRemove`
 * (DELETE). Picking, toggling visibility, going on, going back and cancelling never produce one.
 */
export type SensitiveStep = 'closed' | 'edit' | 'consent' | 'removeConfirm';

export interface SensitiveState {
  step: SensitiveStep;
  field: SensitiveField;
  /** The chosen value; null until the person picks one. */
  value: string | null;
  /** Visible on the profile? Always starts off. */
  visible: boolean;
}

export type SensitiveRequest =
  | { kind: 'put'; field: SensitiveField; value: string; visible: boolean }
  | { kind: 'delete'; field: SensitiveField };

export type SensitiveAction =
  | { type: 'open'; current: { value: string | null; visible: boolean } }
  | { type: 'pick'; value: string }
  | { type: 'setVisible'; visible: boolean }
  | { type: 'continue' }
  | { type: 'back' }
  | { type: 'cancel' }
  | { type: 'agree' }
  | { type: 'askRemove' }
  | { type: 'confirmRemove' };

export function closedState(field: SensitiveField): SensitiveState {
  return { step: 'closed', field, value: null, visible: false };
}

/** "Prefer not to say" is stored but never shown, so the flag is forced off for it. */
export const canBeVisible = (value: string | null): boolean => value !== null && value !== PREFER_NOT_TO_SAY;

export interface SensitiveTransition {
  state: SensitiveState;
  request: SensitiveRequest | null;
}

const stay = (state: SensitiveState): SensitiveTransition => ({ state, request: null });

/** Moves from one step to the next, or stays put when the flow is on another step. */
const moveStep = (state: SensitiveState, from: SensitiveStep, to: SensitiveStep): SensitiveTransition =>
  stay(state.step === from ? { ...state, step: to } : state);

function pick(state: SensitiveState, value: string): SensitiveTransition {
  if (state.step !== 'edit') return stay(state);
  return stay({ ...state, value, visible: canBeVisible(value) && state.visible });
}

function setVisible(state: SensitiveState, visible: boolean): SensitiveTransition {
  if (state.step !== 'edit' || !canBeVisible(state.value)) return stay(state);
  return stay({ ...state, visible });
}

function goToConsent(state: SensitiveState): SensitiveTransition {
  return state.value === null ? stay(state) : moveStep(state, 'edit', 'consent');
}

function confirmRemove(state: SensitiveState): SensitiveTransition {
  const { field } = state;
  if (state.step !== 'removeConfirm') return stay(state);
  return { state: closedState(field), request: { kind: 'delete', field } };
}

function agree(state: SensitiveState): SensitiveTransition {
  const { field, value } = state;
  if (state.step !== 'consent' || value === null) return stay(state);
  return {
    state: closedState(field),
    request: { kind: 'put', field, value, visible: canBeVisible(value) && state.visible },
  };
}

export function reduceSensitive(state: SensitiveState, action: SensitiveAction): SensitiveTransition {
  const { field } = state;
  switch (action.type) {
    case 'open': {
      const value = action.current.value;
      return stay({ step: 'edit', field, value, visible: canBeVisible(value) && action.current.visible });
    }
    case 'pick':
      return pick(state, action.value);
    case 'setVisible':
      return setVisible(state, action.visible);
    case 'continue':
      return goToConsent(state);
    case 'back':
      return moveStep(state, 'consent', 'edit');
    case 'cancel':
      return stay(closedState(field));
    case 'askRemove':
      return moveStep(state, 'closed', 'removeConfirm');
    case 'confirmRemove':
      return confirmRemove(state);
    case 'agree':
      return agree(state);
  }
}
