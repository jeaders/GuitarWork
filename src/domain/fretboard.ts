/**
 * Tastiera della chitarra: accordature, tasto → MIDI, ricerca della posizione.
 * Le corde sono indicizzate da 0 (6ª, la più grave) a 5 (1ª).
 */

import { midiToLabel } from './pitch';

export interface Tuning {
  readonly id: string;
  readonly label: string;
  /** MIDI delle corde a vuoto, dalla 6ª alla 1ª. */
  readonly strings: readonly number[];
  readonly description: string;
}

export const STRING_COUNT = 6;
export const MAX_FRET = 15;

export const STANDARD_TUNING: Tuning = {
  id: 'standard',
  label: 'Standard · E A D G B E',
  strings: [40, 45, 50, 55, 59, 64],
  description: 'Accordatura di riferimento per acustica ed elettrica.',
};

export const DROP_D_TUNING: Tuning = {
  id: 'drop-d',
  label: 'Drop D · D A D G B E',
  strings: [38, 45, 50, 55, 59, 64],
  description: 'Sesta abbassata di un tono: power chord con un solo dito.',
};

export const HALF_STEP_DOWN_TUNING: Tuning = {
  id: 'half-step-down',
  label: 'Eb standard · Eb Ab Db Gb Bb Eb',
  strings: [39, 44, 49, 54, 58, 63],
  description: 'Tutto abbassato di un semitono: timbro più cupo, corde più morbide.',
};

export const DADGAD_TUNING: Tuning = {
  id: 'dadgad',
  label: 'DADGAD · D A D G A D',
  strings: [38, 45, 50, 55, 57, 62],
  description: 'Accordatura modale diffusa in fingerstyle e folk.',
};

export const TUNINGS: readonly Tuning[] = [
  STANDARD_TUNING,
  DROP_D_TUNING,
  HALF_STEP_DOWN_TUNING,
  DADGAD_TUNING,
];

export function getTuning(id: string): Tuning {
  return TUNINGS.find((tuning) => tuning.id === id) ?? STANDARD_TUNING;
}

export interface FretPosition {
  /** 0 = 6ª corda … 5 = 1ª corda. */
  string: number;
  /** 0 = corda a vuoto. */
  fret: number;
}

function assertStringIndex(stringIndex: number): void {
  if (!Number.isInteger(stringIndex) || stringIndex < 0 || stringIndex >= STRING_COUNT) {
    throw new RangeError(`Indice corda non valido: ${stringIndex} (atteso 0–5)`);
  }
}

/** MIDI della nota premuta su una corda a un dato tasto. */
export function fretToMidi(tuning: Tuning, stringIndex: number, fret: number): number {
  assertStringIndex(stringIndex);
  if (!Number.isInteger(fret) || fret < 0 || fret > 24) {
    throw new RangeError(`Tasto non valido: ${fret} (atteso 0–24)`);
  }
  return tuning.strings[stringIndex] + fret;
}

/** Tasto su cui si trova un MIDI su una corda, o null se fuori tastiera. */
export function midiToFretOnString(
  tuning: Tuning,
  stringIndex: number,
  midi: number,
  maxFret: number = MAX_FRET,
): number | null {
  assertStringIndex(stringIndex);
  const fret = midi - tuning.strings[stringIndex];
  return fret >= 0 && fret <= maxFret ? fret : null;
}

/**
 * Posizione più comoda per un MIDI: si preferisce il tasto più basso
 * (mano vicina al capotasto) e, a parità, la corda più grave.
 */
export function findFingering(
  tuning: Tuning,
  midi: number,
  minFret = 0,
  maxFret: number = MAX_FRET,
): FretPosition | null {
  let best: FretPosition | null = null;
  for (let stringIndex = 0; stringIndex < STRING_COUNT; stringIndex++) {
    const fret = midi - tuning.strings[stringIndex];
    if (fret < minFret || fret > maxFret) continue;
    if (!best || fret < best.fret) best = { string: stringIndex, fret };
  }
  return best;
}

/** Tutte le posizioni che producono lo stesso MIDI (utile per i diagrammi). */
export function allPositionsOf(
  tuning: Tuning,
  midi: number,
  maxFret: number = MAX_FRET,
): FretPosition[] {
  const positions: FretPosition[] = [];
  for (let stringIndex = 0; stringIndex < STRING_COUNT; stringIndex++) {
    const fret = midiToFretOnString(tuning, stringIndex, midi, maxFret);
    if (fret !== null) positions.push({ string: stringIndex, fret });
  }
  return positions;
}

/** Etichetta tipo "A2", usata per le corde a vuoto. */
export function openStringLabel(tuning: Tuning, stringIndex: number): string {
  assertStringIndex(stringIndex);
  return midiToLabel(tuning.strings[stringIndex]);
}

/** Numero di corda in notazione chitarristica: 6ª, 5ª … 1ª. */
export function guitarStringNumber(stringIndex: number): number {
  assertStringIndex(stringIndex);
  return STRING_COUNT - stringIndex;
}
