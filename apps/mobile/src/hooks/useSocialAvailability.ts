/**
 * Which social sign-in providers can be offered on this device right now.
 *
 * Google: a client id for this platform is configured (EXPO_PUBLIC_GOOGLE_*). Apple: iOS with OS
 * support, which the OS reports asynchronously, so `apple` is false until the check finishes.
 */

import { useEffect, useState } from 'react';
import { isAppleAvailable, isGoogleConfigured } from '../services/socialAuth';

export interface SocialAvailability {
  apple: boolean;
  google: boolean;
  /** True when at least one provider button will be shown. */
  any: boolean;
}

export function useSocialAvailability(): SocialAvailability {
  const [apple, setApple] = useState(false);
  const google = isGoogleConfigured();

  useEffect(() => {
    let alive = true;
    void isAppleAvailable().then((available) => {
      if (alive) setApple(available);
    });
    return () => {
      alive = false;
    };
  }, []);

  return { apple, google, any: apple || google };
}
