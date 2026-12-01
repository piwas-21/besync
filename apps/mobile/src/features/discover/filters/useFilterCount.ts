import { useEffect, useState } from 'react';
import { discoveryApi, type FeedFilterParams, type FilterCount } from '../../../api/discover';

/** The count is fetched this long after the last change, so dragging a slider is one request. */
export const COUNT_DEBOUNCE_MS = 400;

export type CountState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; count: FilterCount };

/**
 * The approximate "N people" for a filter set. Debounced; a newer set cancels the older request,
 * and a failure is a state, never an exception (the button then just says "Show people").
 */
export function useFilterCount(params: FeedFilterParams, enabled: boolean): CountState {
  const [state, setState] = useState<CountState>({ status: 'loading' });
  // The params object is new on every render: compare by value.
  const key = JSON.stringify(params);

  useEffect(() => {
    if (!enabled) return undefined;
    setState({ status: 'loading' });
    const controller = new AbortController();
    const timer = setTimeout(() => {
      discoveryApi
        .countFilters(params, controller.signal)
        .then((count) => {
          if (!controller.signal.aborted) setState({ status: 'ok', count });
        })
        .catch(() => {
          if (!controller.signal.aborted) setState({ status: 'error' });
        });
    }, COUNT_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `params` is read through `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return state;
}
