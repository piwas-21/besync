/**
 * Development API base URL.
 *
 * Order:
 * 1. EXPO_PUBLIC_API_URL, when set (any platform);
 * 2. web: localhost;
 * 3. a phone or simulator started from Expo (Expo Go / dev build): the machine that serves the
 *    bundle (Expo's hostUri, e.g. "192.168.1.61:8081") — the same machine runs the API on :3000,
 *    so a physical device on the same network reaches it;
 * 4. fallbacks: Android emulator 10.0.2.2, iOS simulator localhost.
 */
import { trimTrailing } from '../utils/trimTrailing';

export interface DevApiUrlInput {
  os: string;
  hostUri?: string | null;
  override?: string | null;
  apiPort?: number;
}

const API_PATH = '/api/v1';

function hostFrom(hostUri: string): string | null {
  // hostUri is "host:port" or "host:port/path"; IPv6 hosts are not used by Expo here.
  const host = hostUri.split('/')[0]?.split(':')[0]?.trim();
  return host || null;
}

export function resolveDevApiUrl({ os, hostUri, override, apiPort = 3000 }: DevApiUrlInput): string {
  const explicit = override?.trim();
  if (explicit) return trimTrailing(explicit, '/');
  if (os === 'web') return `http://localhost:${apiPort}${API_PATH}`;
  const host = hostUri ? hostFrom(hostUri) : null;
  if (host) return `http://${host}:${apiPort}${API_PATH}`;
  if (os === 'android') return `http://10.0.2.2:${apiPort}${API_PATH}`;
  return `http://localhost:${apiPort}${API_PATH}`;
}
