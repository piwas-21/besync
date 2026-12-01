import { useCallback, useMemo, useState } from 'react';
import type { SafetySheetProps } from '../safety/SafetySheet';

export interface ProfileSafety {
  /** Opens the safety sheet at the menu (the hero "⋯" and the row at the end of the profile). */
  open: () => void;
  /** Props for SafetySheet (spread them as they are). */
  sheetProps: Pick<SafetySheetProps, 'visible' | 'onClose' | 'userId' | 'userName' | 'onHide' | 'onDone'>;
}

/**
 * One safety state for a profile on screen. `onHide` (Discover only) and `onDone` (after a report
 * or a block) are passed on to the sheet.
 */
export function useProfileSafety(
  userId: string,
  userName: string,
  options: { onHide?: () => void; onDone?: () => void } = {},
): ProfileSafety {
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => setVisible(true), []);
  const onClose = useCallback(() => setVisible(false), []);
  const { onHide, onDone } = options;

  return useMemo(
    () => ({ open, sheetProps: { visible, onClose, userId, userName, onHide, onDone } }),
    [open, visible, onClose, userId, userName, onHide, onDone],
  );
}
