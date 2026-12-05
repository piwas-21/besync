export const MAX_ANSWER_LENGTH = 300;
export const MIN_ANSWER_LENGTH = 5;

/** Saving stays blocked while a save runs or the answer is still too short. */
export const isSaveBlocked = (isSaving: boolean, answerLength: number): boolean =>
  isSaving || answerLength < MIN_ANSWER_LENGTH;
