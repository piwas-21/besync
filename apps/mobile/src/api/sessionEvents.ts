/**
 * Session end: one path for "the server refused to renew this session".
 *
 * The REST client (client.ts) and the chat socket both end the session through `endSession`,
 * which clears the stored tokens / closes the socket (the registered ender) and then tells
 * listeners (AuthContext) so the UI signs out. No imports from the client or the socket, so
 * either can use it without a cycle.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
let ender: (() => Promise<void>) | null = null;
let ending: Promise<void> | null = null;
let loggingOut = false;

/**
 * True while THIS device logs out (or logs out everywhere). The server then closes the chat
 * socket, and the socket must not react to that by presenting the token being revoked, nor
 * end the session a second time.
 */
export const setLoggingOut = (value: boolean): void => {
  loggingOut = value;
};
export const isLoggingOut = (): boolean => loggingOut;

/** client.ts registers what "ending the session" does (disconnect socket, clear tokens, ...). */
export const registerSessionEnder = (fn: () => Promise<void>): void => {
  ender = fn;
};

/** Subscribe to session ends (AuthContext). Returns the unsubscribe function. */
export const onSessionEnded = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * End the session: run the registered ender (once, even if the REST client and the socket
 * notice at the same time), then notify the listeners.
 */
export const endSession = (): Promise<void> => {
  if (loggingOut) return Promise.resolve(); // an intentional logout is already ending it
  if (!ending) {
    ending = (async () => {
      try {
        if (ender) await ender();
      } finally {
        listeners.forEach((listener) => listener());
      }
    })().finally(() => {
      ending = null;
    });
  }
  return ending;
};
