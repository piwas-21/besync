/**
 * useYourTurn
 * How many conversations wait for your answer, and the server cap (GET /chat/your-turn).
 * Refreshes every time the screen gains focus. A failed refresh keeps the last known value.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { chatApi } from '../api/chat';

/** Server default (your-turn.service.ts), shown until the first answer arrives. */
const DEFAULT_CAP = 6;

interface YourTurn {
  count: number;
  cap: number;
}

export function useYourTurn() {
  const [state, setState] = useState<YourTurn>({ count: 0, cap: DEFAULT_CAP });
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const { yourTurnCount, yourTurnCap } = await chatApi.getYourTurn();
      if (mountedRef.current) setState({ count: yourTurnCount, cap: yourTurnCap });
    } catch {
      // Keep the last known value: a blip must not make the counter jump or disappear.
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  return {
    count: state.count,
    cap: state.cap,
    atCap: state.count >= state.cap,
    loading,
    refresh,
  };
}
