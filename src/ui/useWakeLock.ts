import { useEffect } from 'react';

/**
 * Tiene sveglio lo schermo mentre `active` è vero.
 *
 * Usa la Screen Wake Lock API (Chrome, Edge, Safari 16.4+). Dove non esiste o
 * il permesso viene negato non succede nulla: l'app continua a funzionare.
 * Il browser rilascia il blocco quando la scheda va in background, quindi al
 * ritorno lo si richiede.
 */

interface WakeLockSentinelLike {
  readonly released: boolean;
  release(): Promise<void>;
}

interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

function wakeLockApi(): WakeLockLike | null {
  if (typeof navigator === 'undefined') return null;
  const api = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock;
  return api ?? null;
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const api = wakeLockApi();
    if (!api) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const request = () => {
      api
        .request('screen')
        .then((lock) => {
          if (disposed) {
            void lock.release().catch(() => undefined);
            return;
          }
          sentinel = lock;
        })
        .catch(() => undefined);
    };

    request();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && (sentinel === null || sentinel.released)) {
        request();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      const lock = sentinel;
      sentinel = null;
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
