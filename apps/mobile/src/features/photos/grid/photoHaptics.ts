import * as Haptics from 'expo-haptics';

/** Haptics are a nicety: a missing native module or a rejected promise never breaks a drag. */
function play(run: () => Promise<void>): void {
  try {
    run().catch(() => undefined);
  } catch {
    // no haptics available
  }
}

/** The three moments of a photo drag. The sortable library's own haptics stay off. */
export const photoHaptics = {
  /** The photo lifted off the grid. */
  lift: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** The dragged photo moved over another slot. */
  slotChange: () => play(() => Haptics.selectionAsync()),
  /** The photo was dropped and the new order is being saved. */
  drop: () => play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
