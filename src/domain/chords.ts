/**
 * Libreria di voicing per chitarra.
 *
 * Convenzione: `frets` è un array di 6 valori, dalla 6ª corda alla 1ª.
 *   -1 = corda non suonata, 0 = corda a vuoto, n = tasto n.
 *
 * Ogni voicing è validato dai test (estensione massima 4 tasti, almeno due
 * corde suonate): così un errore nei dati non arriva mai all'interfaccia.
 */

import { midiToNoteName, pitchClass } from './pitch';
import { STANDARD_TUNING, type Tuning } from './fretboard';

export type InstrumentTag = 'acustica' | 'elettrica';

export type ChordQuality =
  | 'maggiore'
  | 'minore'
  | 'settima'
  | 'minore-settima'
  | 'sospesa'
  | 'nona-aggiunta'
  | 'quinta';

export const QUALITY_LABEL: Record<ChordQuality, string> = {
  maggiore: 'maggiore',
  minore: 'minore',
  settima: 'settima di dominante',
  'minore-settima': 'minore settima',
  sospesa: 'sospesa',
  'nona-aggiunta': 'nona aggiunta',
  quinta: 'quinta (power chord)',
};

export interface Barre {
  readonly fret: number;
  readonly fromString: number;
  readonly toString: number;
}

export interface ChordShape {
  readonly id: string;
  readonly name: string;
  readonly rootPc: number;
  readonly quality: ChordQuality;
  readonly frets: readonly number[];
  /** Diteggiature 0 = nessuna (corda a vuoto), 1–4 = dito. */
  readonly fingers?: readonly number[];
  readonly barre?: Barre;
  readonly tags: readonly InstrumentTag[];
  readonly difficulty: 1 | 2 | 3;
  readonly tip: string;
}

/** Definizione compatta: calcola rootPc dalla tonica dichiarata. */
interface ShapeInput {
  id: string;
  name: string;
  root: string;
  quality: ChordQuality;
  frets: readonly number[];
  fingers?: readonly number[];
  barre?: Barre;
  tags: readonly InstrumentTag[];
  difficulty: 1 | 2 | 3;
  tip: string;
}

const ROOT_TO_PC: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function define(input: ShapeInput): ChordShape {
  const rootPc = ROOT_TO_PC[input.root];
  if (rootPc === undefined) throw new Error(`Tonica sconosciuta: ${input.root}`);
  const { root: _root, ...rest } = input;
  return { ...rest, rootPc };
}

const BOTH: readonly InstrumentTag[] = ['acustica', 'elettrica'];
const ELECTRIC: readonly InstrumentTag[] = ['elettrica'];

export const CHORD_SHAPES: readonly ChordShape[] = [
  define({
    id: 'em',
    name: 'Em',
    root: 'E',
    quality: 'minore',
    frets: [0, 2, 2, 0, 0, 0],
    fingers: [0, 2, 3, 0, 0, 0],
    tags: BOTH,
    difficulty: 1,
    tip: 'Il primo accordo di quasi tutti: due dita, tutte le corde suonano. Cerca la 6ª corda a vuoto piena e tonda.',
  }),
  define({
    id: 'am',
    name: 'Am',
    root: 'A',
    quality: 'minore',
    frets: [-1, 0, 2, 2, 1, 0],
    fingers: [0, 0, 2, 3, 1, 0],
    tags: BOTH,
    difficulty: 1,
    tip: 'La 6ª corda è muta: il plettro parte dalla 5ª. Il medio e l’anulare restano in comune con Em.',
  }),
  define({
    id: 'c',
    name: 'C',
    root: 'C',
    quality: 'maggiore',
    frets: [-1, 3, 2, 0, 1, 0],
    fingers: [0, 3, 2, 0, 1, 0],
    tags: BOTH,
    difficulty: 2,
    tip: 'Arcua la mano: l’indice sulla 2ª corda non deve spegnere la 1ª a vuoto. La 6ª corda è muta.',
  }),
  define({
    id: 'g',
    name: 'G',
    root: 'G',
    quality: 'maggiore',
    frets: [3, 2, 0, 0, 0, 3],
    fingers: [2, 1, 0, 0, 0, 3],
    tags: BOTH,
    difficulty: 1,
    tip: 'Forma a 3 dita: plettra tutte e sei le corde. Passaggio G→C: muovi solo due dita.',
  }),
  define({
    id: 'd',
    name: 'D',
    root: 'D',
    quality: 'maggiore',
    frets: [-1, -1, 0, 2, 3, 2],
    fingers: [0, 0, 0, 1, 3, 2],
    tags: BOTH,
    difficulty: 1,
    tip: 'Triangolo stretto sulle tre corde acute. Il pollice resta dietro al manico, non sopra.',
  }),
  define({
    id: 'a',
    name: 'A',
    root: 'A',
    quality: 'maggiore',
    frets: [-1, 0, 2, 2, 2, 0],
    fingers: [0, 0, 1, 2, 3, 0],
    tags: BOTH,
    difficulty: 1,
    tip: 'Tre dita affiancate al 2° tasto. Se una corda ronza, controlla che le dita siano in punta.',
  }),
  define({
    id: 'e',
    name: 'E',
    root: 'E',
    quality: 'maggiore',
    frets: [0, 2, 2, 1, 0, 0],
    fingers: [0, 2, 3, 1, 0, 0],
    tags: BOTH,
    difficulty: 2,
    tip: 'Come Em con l’indice aggiunto sulla 3ª corda. Utile per il barré di Fa: è la stessa forma.',
  }),
  define({
    id: 'dm',
    name: 'Dm',
    root: 'D',
    quality: 'minore',
    frets: [-1, -1, 0, 2, 3, 1],
    fingers: [0, 0, 0, 2, 3, 1],
    tags: BOTH,
    difficulty: 2,
    tip: 'Il medio va al 3° tasto della 2ª corda, l’indice al 1° della 1ª: dita compatte, non schiacciate.',
  }),
  define({
    id: 'em7',
    name: 'Em7',
    root: 'E',
    quality: 'minore-settima',
    frets: [0, 2, 0, 0, 0, 0],
    fingers: [0, 2, 0, 0, 0, 0],
    tags: BOTH,
    difficulty: 1,
    tip: 'Due dita e molta atmosfera: perfetto per arpeggi lenti.',
  }),
  define({
    id: 'am7',
    name: 'Am7',
    root: 'A',
    quality: 'minore-settima',
    frets: [-1, 0, 2, 0, 1, 0],
    fingers: [0, 0, 2, 0, 1, 0],
    tags: BOTH,
    difficulty: 2,
    tip: 'Come Am senza l’anulare: suono più aperto, ottimo nel funk e nel soul.',
  }),
  define({
    id: 'cadd9',
    name: 'Cadd9',
    root: 'C',
    quality: 'nona-aggiunta',
    frets: [-1, 3, 2, 0, 3, 0],
    fingers: [0, 3, 2, 0, 4, 0],
    tags: BOTH,
    difficulty: 2,
    tip: 'Variante di C con il Re acuto: il classico “C brillante” del rock acustico.',
  }),
  define({
    id: 'dsus4',
    name: 'Dsus4',
    root: 'D',
    quality: 'sospesa',
    frets: [-1, -1, 0, 2, 3, 3],
    fingers: [0, 0, 0, 1, 2, 3],
    tags: BOTH,
    difficulty: 2,
    tip: 'La 1ª corda sale al 3° tasto. D→Dsus4→D è un’ottima palestra di cambi minimi.',
  }),
  define({
    id: 'a7',
    name: 'A7',
    root: 'A',
    quality: 'settima',
    frets: [-1, 0, 2, 0, 2, 0],
    fingers: [0, 0, 2, 0, 3, 0],
    tags: BOTH,
    difficulty: 2,
    tip: 'Due dita sole: settima di dominante, tensione che chiede di risolvere su D.',
  }),
  define({
    id: 'd7',
    name: 'D7',
    root: 'D',
    quality: 'settima',
    frets: [-1, -1, 0, 2, 1, 2],
    fingers: [0, 0, 0, 2, 1, 3],
    tags: BOTH,
    difficulty: 2,
    tip: 'Settima di dominante che risolve su Sol: la trovi in ogni blues e in metà del folk.',
  }),
  define({
    id: 'e7',
    name: 'E7',
    root: 'E',
    quality: 'settima',
    frets: [0, 2, 0, 1, 0, 0],
    fingers: [0, 2, 0, 1, 0, 0],
    tags: BOTH,
    difficulty: 1,
    tip: 'Blues in Mi: alterna E7 e A7 per il giro di dodici battute.',
  }),
  define({
    id: 'b7',
    name: 'B7',
    root: 'B',
    quality: 'settima',
    frets: [-1, 2, 1, 2, 0, 2],
    fingers: [0, 2, 1, 3, 0, 4],
    tags: BOTH,
    difficulty: 2,
    tip: 'Accordo “a forbice”: indice e medio incrociati. Risolve su Mi o su Em.',
  }),
  define({
    id: 'g7',
    name: 'G7',
    root: 'G',
    quality: 'settima',
    frets: [3, 2, 0, 0, 0, 1],
    fingers: [3, 2, 0, 0, 0, 1],
    tags: BOTH,
    difficulty: 2,
    tip: 'Indice sulla 1ª corda al 1° tasto: attenzione che non tocchi la 2ª a vuoto.',
  }),
  define({
    id: 'f',
    name: 'F barré',
    root: 'F',
    quality: 'maggiore',
    frets: [1, 3, 3, 2, 1, 1],
    fingers: [1, 3, 4, 2, 1, 1],
    barre: { fret: 1, fromString: 0, toString: 5 },
    tags: BOTH,
    difficulty: 3,
    tip: 'Il barré è la soglia di ogni chitarrista. Indice piatto vicino al tasto, pollice basso dietro il manico: premi con l’osso, non con la punta.',
  }),
  define({
    id: 'bm',
    name: 'Bm barré',
    root: 'B',
    quality: 'minore',
    frets: [-1, 2, 4, 4, 3, 2],
    fingers: [0, 1, 3, 4, 2, 1],
    barre: { fret: 2, fromString: 1, toString: 5 },
    tags: BOTH,
    difficulty: 3,
    tip: 'Stessa forma di Am spostata al 2° tasto. La 6ª corda resta muta.',
  }),
  define({
    id: 'bb',
    name: 'Bb barré',
    root: 'Bb',
    quality: 'maggiore',
    frets: [-1, 1, 3, 3, 3, 1],
    fingers: [0, 1, 2, 3, 4, 1],
    barre: { fret: 1, fromString: 1, toString: 5 },
    tags: BOTH,
    difficulty: 3,
    tip: 'Forma di La barrata al 1° tasto: la più scomoda, quindi la migliore per allenare la pressione.',
  }),
  define({
    id: 'e5',
    name: 'E5',
    root: 'E',
    quality: 'quinta',
    frets: [0, 2, 2, -1, -1, -1],
    tags: ELECTRIC,
    difficulty: 1,
    tip: 'Power chord: solo tonica e quinta, nessuna terza. Suona “né maggiore né minore”, per questo funziona ovunque.',
  }),
  define({
    id: 'a5',
    name: 'A5',
    root: 'A',
    quality: 'quinta',
    frets: [-1, 0, 2, 2, -1, -1],
    tags: ELECTRIC,
    difficulty: 1,
    tip: 'Tonica sulla 5ª corda: la forma mobile più usata nel rock.',
  }),
  define({
    id: 'd5',
    name: 'D5',
    root: 'D',
    quality: 'quinta',
    frets: [-1, -1, 0, 2, 3, -1],
    tags: ELECTRIC,
    difficulty: 1,
    tip: 'Power chord sulle corde acute: suono più tagliente, ottimo per riff veloci.',
  }),
  define({
    id: 'c5',
    name: 'C5',
    root: 'C',
    quality: 'quinta',
    frets: [-1, 3, 5, 5, -1, -1],
    tags: ELECTRIC,
    difficulty: 2,
    tip: 'Forma mobile con tonica sulla 5ª corda: spostala per ottenere qualsiasi power chord.',
  }),
  define({
    id: 'g5',
    name: 'G5',
    root: 'G',
    quality: 'quinta',
    frets: [3, 5, 5, -1, -1, -1],
    tags: ELECTRIC,
    difficulty: 2,
    tip: 'Tonica sulla 6ª corda al 3° tasto: stessa forma di E5 spostata di tre tasti.',
  }),
  define({
    id: 'b5',
    name: 'B5',
    root: 'B',
    quality: 'quinta',
    frets: [-1, 2, 4, 4, -1, -1],
    tags: ELECTRIC,
    difficulty: 2,
    tip: 'Power chord di Si: attenzione a non far suonare le corde acute, vanno smorzate col palmo.',
  }),
];

export function getChord(id: string): ChordShape | undefined {
  return CHORD_SHAPES.find((chord) => chord.id === id);
}

/** MIDI delle corde suonate, dalla più grave alla più acuta. */
export function shapeToMidis(chord: ChordShape, tuning: Tuning = STANDARD_TUNING): number[] {
  const midis: number[] = [];
  chord.frets.forEach((fret, stringIndex) => {
    if (fret >= 0) midis.push(tuning.strings[stringIndex] + fret);
  });
  return midis;
}

/** Estensione della diteggiatura in tasti (0 per un accordo tutto a vuoto). */
export function shapeSpan(chord: ChordShape): number {
  const pressed = chord.frets.filter((fret) => fret > 0);
  if (pressed.length === 0) return 0;
  return Math.max(...pressed) - Math.min(...pressed);
}

export function shapePitchClasses(chord: ChordShape): ReadonlySet<number> {
  return new Set(shapeToMidis(chord).map((midi) => pitchClass(midi)));
}

/** Errori strutturali della diteggiatura; array vuoto se è valida. */
export function validateShape(chord: ChordShape): string[] {
  const problems: string[] = [];
  if (chord.frets.length !== 6) {
    problems.push(`"${chord.id}": attese 6 corde, trovate ${chord.frets.length}`);
    return problems;
  }
  chord.frets.forEach((fret, index) => {
    if (!Number.isInteger(fret) || fret < -1 || fret > 19) {
      problems.push(`"${chord.id}": tasto ${fret} non valido sulla corda ${index}`);
    }
  });
  const sounding = chord.frets.filter((fret) => fret >= 0).length;
  if (sounding < 2) problems.push(`"${chord.id}": servono almeno 2 corde suonate`);
  if (shapeSpan(chord) > 4) {
    problems.push(`"${chord.id}": estensione ${shapeSpan(chord)} tasti, oltre il limite di 4`);
  }
  if (chord.fingers && chord.fingers.length !== 6) {
    problems.push(`"${chord.id}": le diteggiature devono avere 6 valori`);
  }
  if (chord.barre && (chord.barre.fret < 1 || chord.barre.fret > 19)) {
    problems.push(`"${chord.id}": barré fuori range`);
  }
  return problems;
}

/** Power chord mobile: tonica sulla 6ª (indice 0) o 5ª corda (indice 1). */
export function powerChord(
  rootString: 0 | 1,
  fret: number,
  tuning: Tuning = STANDARD_TUNING,
): ChordShape {
  if (!Number.isInteger(fret) || fret < 0 || fret > 17) {
    throw new RangeError(`Tasto fuori range 0–17: ${fret}`);
  }
  const frets =
    rootString === 0
      ? [fret, fret + 2, fret + 2, -1, -1, -1]
      : [-1, fret, fret + 2, fret + 2, -1, -1];
  const rootMidi = tuning.strings[rootString] + fret;
  return {
    id: `power-${rootString}-${fret}`,
    name: `${midiToNoteName(rootMidi)}5`,
    rootPc: pitchClass(rootMidi),
    quality: 'quinta',
    frets,
    tags: ELECTRIC,
    difficulty: 1,
    tip: `Tonica ${midiToNoteName(rootMidi)} sulla ${rootString === 0 ? '6ª' : '5ª'} corda, ${fret}° tasto: stessa forma, posizione diversa.`,
  };
}

export function filterShapes(options: {
  instrument?: InstrumentTag | 'tutte';
  difficulty?: 1 | 2 | 3 | 'tutte';
  search?: string;
}): ChordShape[] {
  const { instrument = 'tutte', difficulty = 'tutte', search = '' } = options;
  const needle = search.trim().toLowerCase();
  return CHORD_SHAPES.filter((chord) => {
    if (instrument !== 'tutte' && !chord.tags.includes(instrument)) return false;
    if (difficulty !== 'tutte' && chord.difficulty !== difficulty) return false;
    if (needle.length > 0 && !chord.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}
