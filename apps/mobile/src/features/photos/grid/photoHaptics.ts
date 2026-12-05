import * as Haptics from 'expo-haptics';

async function attempt(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch {
    // no haptics available
  }
}

/** Haptics are a nicety: a missing native module or a rejected promise never breaks a drag. */
function play(run: () => Promise<void>): void {
  void attempt(run);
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
