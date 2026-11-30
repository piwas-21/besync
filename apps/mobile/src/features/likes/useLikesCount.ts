/**
 * useLikesCount: how many likes wait for you (the Likes tab badge), from the received-likes
 * summary. Refreshes whenever the screen gains focus, on tab press (the caller wires `refresh`),
 * and when the Likes screen reports a change (like back, "Not for me"). A failed refresh keeps
 * the last known value.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { likesApi } from '../../api/likes';

type Listener = () => void;

let listeners: readonly Listener[] = [];

/** Called by the Likes screen after the list changed, so the badge catches up at once. */
export function notifyLikesChanged(): void {
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: Listener): (() => void) => {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
};

export function useLikesCount() {
  const [count, setCount] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const summary = await likesApi.getSummary();
      if (mountedRef.current) setCount(summary.count);
    } catch {
      // Keep the last known value: a blip must not make the badge jump or disappear.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => subscribe(() => void refresh()), [refresh]);

  return { count, refresh };
}
