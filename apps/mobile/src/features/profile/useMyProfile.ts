import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { profileApi, type Profile } from '../../api/profile';

export type MyProfileState =
  | { status: 'loading' }
  | { status: 'ready'; profile: Profile }
  /** 404: this account has no profile yet. */
  | { status: 'none' }
  /** Any other failure: say so, never offer to create a profile over a bad connection. */
  | { status: 'error' };

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

/** Your own profile, loaded whenever the screen gains focus. A reload keeps showing what it has. */
export function useMyProfile() {
  const [state, setState] = useState<MyProfileState>({ status: 'loading' });
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = (requestRef.current += 1);
    setState((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }));
    try {
      const profile = await profileApi.getMyProfile();
      if (request === requestRef.current) setState({ status: 'ready', profile });
    } catch (err) {
      if (request === requestRef.current) setState({ status: statusOf(err) === 404 ? 'none' : 'error' });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        // Leaving the screen retires a request still in flight.
        requestRef.current += 1;
      };
    }, [load]),
  );

  return { state, reload: load };
}
