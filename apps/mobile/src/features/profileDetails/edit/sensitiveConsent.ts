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

export function reduceSensitive(state: SensitiveState, action: SensitiveAction): SensitiveTransition {
  const { field } = state;
  switch (action.type) {
    case 'open': {
      const value = action.current.value;
      return stay({ step: 'edit', field, value, visible: canBeVisible(value) && action.current.visible });
    }
    case 'pick':
      if (state.step !== 'edit') return stay(state);
      return stay({ ...state, value: action.value, visible: canBeVisible(action.value) && state.visible });
    case 'setVisible':
      if (state.step !== 'edit' || !canBeVisible(state.value)) return stay(state);
      return stay({ ...state, visible: action.visible });
    case 'continue':
      return state.step === 'edit' && state.value !== null ? stay({ ...state, step: 'consent' }) : stay(state);
    case 'back':
      return state.step === 'consent' ? stay({ ...state, step: 'edit' }) : stay(state);
    case 'cancel':
      return stay(closedState(field));
    case 'askRemove':
      return state.step === 'closed' ? stay({ ...state, step: 'removeConfirm' }) : stay(state);
    case 'confirmRemove':
      return state.step === 'removeConfirm'
        ? { state: closedState(field), request: { kind: 'delete', field } }
        : stay(state);
    case 'agree':
      if (state.step !== 'consent' || state.value === null) return stay(state);
      return {
        state: closedState(field),
        request: { kind: 'put', field, value: state.value, visible: canBeVisible(state.value) && state.visible },
      };
  }
}
