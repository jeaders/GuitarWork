/**
 * Scale come dati: ogni esercizio melodico deriva da qui, non da tablature
 * scritte a mano. Aggiungere una scala significa aggiungere una riga.
 */

import { pitchClass } from './pitch';
import { STRING_COUNT, type FretPosition, type Tuning } from './fretboard';

export type ScaleId =
  | 'maggiore'
  | 'minore-naturale'
  | 'pentatonica-minore'
  | 'pentatonica-maggiore'
  | 'blues';

export interface ScaleDef {
  readonly id: ScaleId;
  readonly label: string;
  /** Semitoni dalla tonica. */
  readonly intervals: readonly number[];
  readonly usage: string;
}

export const SCALES: Record<ScaleId, ScaleDef> = {
  maggiore: {
    id: 'maggiore',
    label: 'Maggiore',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    usage: 'Base della tonalità: melodie, arpeggi e giri armonici.',
  },
  'minore-naturale': {
    id: 'minore-naturale',
    label: 'Minore naturale',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    usage: 'Tonalità minore relativa, ballad e rock melodico.',
  },
  'pentatonica-minore': {
    id: 'pentatonica-minore',
    label: 'Pentatonica minore',
    intervals: [0, 3, 5, 7, 10],
    usage: 'Il primo vocabolario per assoli rock e blues.',
  },
  'pentatonica-maggiore': {
    id: 'pentatonica-maggiore',
    label: 'Pentatonica maggiore',
    intervals: [0, 2, 4, 7, 9],
    usage: 'Country, pop e fraseggi luminosi.',
  },
  blues: {
    id: 'blues',
    label: 'Blues (esatonale)',
    intervals: [0, 3, 5, 6, 7, 10],
    usage: 'Pentatonica minore con la blue note (b5).',
  },
};

export function getScale(id: ScaleId): ScaleDef {
  return SCALES[id];
}

export function isScaleId(value: string): value is ScaleId {
  return Object.prototype.hasOwnProperty.call(SCALES, value);
}

/**
 * Sequenza ascendente della scala a partire dalla tonica indicata.
 * Con `octaves = 1` e `includeTop = true` si ottengono 8 note (ottava inclusa).
 */
export function scaleRunMidis(
  scaleId: ScaleId,
  rootMidi: number,
  octaves = 1,
  includeTop = true,
): number[] {
  if (!Number.isInteger(octaves) || octaves < 1) {
    throw new RangeError(`Numero di ottave non valido: ${octaves}`);
  }
  const { intervals } = getScale(scaleId);
  const notes: number[] = [];
  for (let octave = 0; octave < octaves; octave++) {
    for (const interval of intervals) {
      notes.push(rootMidi + octave * 12 + interval);
    }
  }
  if (includeTop) notes.push(rootMidi + octaves * 12);
  return notes;
}

/** Classi di altezza della scala: usato per validare gli esercizi. */
export function scalePitchClasses(scaleId: ScaleId, rootPc: number): ReadonlySet<number> {
  return new Set(getScale(scaleId).intervals.map((interval) => pitchClass(rootPc + interval)));
}

/**
 * Mappa della scala sulla tastiera: tutte le posizioni che appartengono alla
 * scala in una finestra di tasti. Serve alla jam guidata: vedi dove sono le
 * note buone invece di indovinare.
 */
export function scalePositions(
  tuning: Tuning,
  scaleId: ScaleId,
  rootPc: number,
  minFret = 0,
  maxFret = 12,
): FretPosition[] {
  if (maxFret < minFret) throw new RangeError(`Finestra tasti non valida: ${minFret}–${maxFret}`);
  const classes = scalePitchClasses(scaleId, rootPc);
  const positions: FretPosition[] = [];
  for (let stringIndex = 0; stringIndex < STRING_COUNT; stringIndex++) {
    for (let fret = minFret; fret <= maxFret; fret++) {
      if (classes.has(pitchClass(tuning.strings[stringIndex] + fret))) {
        positions.push({ string: stringIndex, fret });
      }
    }
  }
  return positions;
}
