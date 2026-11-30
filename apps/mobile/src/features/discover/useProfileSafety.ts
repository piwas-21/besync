import { useCallback, useMemo, useState } from 'react';
import { useBlockUser } from '../safety/useBlockUser';

export interface ProfileSafety {
  /** What the story needs: the "⋯" button and the two text buttons at the end. */
  story: { onMore: () => void; onReport: () => void; onBlock: () => void };
  /** Props for SafetyOverflowSheet (spread them as they are). */
  sheet: {
    visible: boolean;
    onClose: () => void;
    userId: string;
    userName: string;
    onDone?: () => void;
    reportFirst: boolean;
  };
}

/**
 * One safety state for a profile on screen: the "⋯" sheet, "Report {name}" (the report form, first)
 * and "Block {name}" (the same native confirm as the sheet). `onDone` runs after a block or report.
 */
export function useProfileSafety(userId: string, userName: string, onDone?: () => void): ProfileSafety {
  const [open, setOpen] = useState<null | 'menu' | 'report'>(null);
  const { confirmBlock } = useBlockUser();
  const close = useCallback(() => setOpen(null), []);
  const onMore = useCallback(() => setOpen('menu'), []);
  const onReport = useCallback(() => setOpen('report'), []);
  const onBlock = useCallback(() => confirmBlock(userId, userName, onDone), [confirmBlock, userId, userName, onDone]);

  return useMemo(
    () => ({
      story: { onMore, onReport, onBlock },
      sheet: { visible: open !== null, onClose: close, userId, userName, onDone, reportFirst: open === 'report' },
    }),
    [onMore, onReport, onBlock, open, close, userId, userName, onDone],
  );
}
