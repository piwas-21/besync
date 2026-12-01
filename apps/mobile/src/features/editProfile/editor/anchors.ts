import { createContext, useContext } from 'react';

/**
 * Where a deep link (T-160) lands in the editor: a section (`photos`, `prompts`) or a row.
 * `lifestyle` is the Exercise row, `familyPlans` Wants kids, `lookingFor` What I look for. Every
 * field a filter can name has its own anchor (T-214), so "Add yours first" lands on that row:
 * `intention` is the Looking for row, `kids` Has kids.
 */
export type EditorAnchor =
  | 'photos'
  | 'bio'
  | 'prompts'
  | 'height'
  | 'job'
  | 'education'
  | 'lifestyle'
  | 'familyPlans'
  | 'interests'
  | 'languages'
  | 'lookingFor'
  | 'intention'
  | 'kids'
  | 'drinking'
  | 'smoking'
  | 'cannabis'
  | 'starSign'
  // Whole cards, for the coaching jumps (T-219).
  | 'aboutYou'
  | 'vitals'
  | 'matters';

/** The params of the EditProfile route that the editor reads. */
export interface EditProfileParams {
  mode?: 'create' | 'edit';
  focus?: EditorAnchor;
}

interface AnchorContextValue {
  /** The anchor currently flashing, or null. */
  highlight: EditorAnchor | null;
  /** A section or row says where it sits: `getY` returns its y inside the scroll content. */
  report: (anchor: EditorAnchor, getY: () => number) => void;
}

export const AnchorContext = createContext<AnchorContextValue>({ highlight: null, report: () => undefined });

export const useAnchors = (): AnchorContextValue => useContext(AnchorContext);
