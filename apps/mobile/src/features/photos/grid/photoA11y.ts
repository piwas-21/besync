import type { AccessibilityActionInfo } from 'react-native';
import { t } from '../../../i18n';

export type PhotoActionName = 'activate' | 'moveEarlier' | 'moveLater' | 'makeMain' | 'remove';

/** What a screen reader can do with the photo in slot `index` (zero-based) without dragging. */
export function photoAccessibilityActions(index: number, total: number): (AccessibilityActionInfo & { name: PhotoActionName })[] {
  return [
    // The tap is a gesture-handler gesture, so a screen reader's double tap needs its own action.
    { name: 'activate' as const },
    ...(index > 0 ? [{ name: 'moveEarlier' as const, label: t('editProfile.photos.action.moveEarlier') }] : []),
    ...(index < total - 1 ? [{ name: 'moveLater' as const, label: t('editProfile.photos.action.moveLater') }] : []),
    ...(index > 0 ? [{ name: 'makeMain' as const, label: t('editProfile.photos.action.makeMain') }] : []),
    { name: 'remove' as const, label: t('editProfile.photos.action.remove') },
  ];
}

/** "Photo 2 of 4", plus ", main photo" for the first one. */
export function photoAccessibilityLabel(index: number, total: number): string {
  return t(index === 0 ? 'editProfile.photos.slotMain' : 'editProfile.photos.slot', { n: index + 1, total });
}
