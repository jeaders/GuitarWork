import {
  STORAGE_KEY,
  createInitialState,
  parseState,
  serializeState,
  type ProgressState,
} from '../domain/storage';

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    // Alcuni browser bloccano localStorage in modalità privata o con cookie disattivati.
    return null;
  }
}

export function readStoredState(now: number = Date.now()): ProgressState {
  const store = storage();
  if (!store) return createInitialState(now);
  try {
    return parseState(store.getItem(STORAGE_KEY), now);
  } catch {
    return createInitialState(now);
  }
}

/** Scrittura best-effort: in caso di quota piena l'app continua a funzionare. */
export function writeStoredState(state: ProgressState): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, serializeState(state));
    return true;
  } catch {
    return false;
  }
}
