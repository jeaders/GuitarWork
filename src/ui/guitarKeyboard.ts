/**
 * Mappatura della chitarra sulla tastiera fisica.
 *
 * Si usa `event.code` (posizione del tasto, es. KeyA) e non `event.key`
 * (carattere prodotto): così la mappatura resta la stessa su QWERTY,
 * AZERTY, QWERTZ e tastiere esterne.
 */

export interface GuitarKeyBinding {
  readonly code: string;
  readonly label: string;
  /** 0 = 6ª corda, 5 = 1ª corda. */
  readonly stringIndex: number;
}

export const GUITAR_KEYS: readonly GuitarKeyBinding[] = [
  { code: 'KeyA', label: 'A', stringIndex: 0 },
  { code: 'KeyS', label: 'S', stringIndex: 1 },
  { code: 'KeyD', label: 'D', stringIndex: 2 },
  { code: 'KeyF', label: 'F', stringIndex: 3 },
  { code: 'KeyG', label: 'G', stringIndex: 4 },
  { code: 'KeyH', label: 'H', stringIndex: 5 },
];

const STRING_BY_CODE = new Map(GUITAR_KEYS.map((binding) => [binding.code, binding.stringIndex]));
const STRING_BY_LABEL = new Map(GUITAR_KEYS.map((binding) => [binding.label, binding.stringIndex]));

/** Indice della corda per un codice fisico, oppure null se il tasto non è mappato. */
export function stringIndexForCode(code: string): number | null {
  return STRING_BY_CODE.get(code) ?? null;
}

/** Fallback per i layout che producono una lettera diversa dalla posizione fisica. */
export function stringIndexForLabel(label: string): number | null {
  return STRING_BY_LABEL.get(label.toUpperCase()) ?? null;
}

/** Campi in cui i tasti devono scrivere, non suonare. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== 'string') return false;
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'SELECT' ||
    element.tagName === 'TEXTAREA' ||
    element.isContentEditable === true
  );
}

export interface SpaceContext {
  /** Il focus è dentro la chitarra (sezione o corde). */
  readonly focusedOnStage: boolean;
  /** Il puntatore è sopra la chitarra. */
  readonly hovered: boolean;
  /** Il focus è su un controllo (pulsante, link, campo): Spazio deve attivarlo. */
  readonly focusedIsControl: boolean;
}

/**
 * Spazio fa la pennata solo se la chitarra è a fuoco o sotto il puntatore,
 * e mai se il focus è su un controllo: lì Spazio deve restare nativo.
 */
export function shouldStrumOnSpace({
  focusedOnStage,
  hovered,
  focusedIsControl,
}: SpaceContext): boolean {
  if (focusedIsControl) return false;
  return focusedOnStage || hovered;
}
