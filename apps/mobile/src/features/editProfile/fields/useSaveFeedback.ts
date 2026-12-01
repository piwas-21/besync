import { useCallback } from 'react';
import { haptics, useToast } from '../../../design';
import { t } from '../../../i18n';

/**
 * What the person feels and sees after a per-field save (spec section 4):
 * a quiet "Saved" toast with the success haptic, or an error toast that offers "Try again".
 * Nothing here blocks: the editor stays usable under the toast.
 */
export function useSaveFeedback() {
  const toast = useToast();

  /** A save that went through (a sheet that saved with its own button). */
  const saved = useCallback(() => {
    haptics.success();
    toast.show({ message: t('toast.saved'), tone: 'success' });
  }, [toast]);

  /**
   * Runs an optimistic save. The caller's save already rolled the value back when it failed;
   * the toast then offers to send the same change again.
   */
  const run = useCallback(
    async (attempt: () => Promise<boolean>): Promise<boolean> => {
      const ok = await attempt();
      if (ok) {
        saved();
        return true;
      }
      toast.show({
        message: t('editProfile.saveFailed'),
        tone: 'error',
        action: { label: t('editProfile.tryAgain'), onPress: () => void run(attempt) },
      });
      return false;
    },
    [saved, toast],
  );

  return { saved, run };
}
