/**
 * Device location for onboarding: ask for the "while using the app" permission, then read one
 * coarse position. Nothing here runs at app start; the onboarding location step is the only caller,
 * and it explains the benefit before the system prompt appears. Never throws.
 */

import * as Location from 'expo-location';

export type LocationOutcome =
  | { status: 'granted'; latitude: number; longitude: number }
  | { status: 'granted-no-fix' }
  | { status: 'denied' };

/** Asks the system for permission and, when allowed, reads where the device is (balanced accuracy). */
export async function askForLocation(): Promise<LocationOutcome> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { status: 'denied' };
  } catch {
    return { status: 'denied' };
  }
  try {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { status: 'granted', latitude: coords.latitude, longitude: coords.longitude };
  } catch {
    return { status: 'granted-no-fix' };
  }
}
