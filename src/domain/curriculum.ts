/**
 * Curricolo come dato: ogni esercizio è una sequenza di "step" (nota o accordo)
 * generata da funzioni pure sulla tastiera e sulle scale. Nessuna tablatura
 * scritta a mano, quindi nessuna incoerenza fra diagramma, audio e punteggio.
 */

import {
  STRING_COUNT,
  findFingering,
  guitarStringNumber,
  type FretPosition,
  type Tuning,
} from './fretboard';
import { midiToLabel } from './pitch';
import { scaleRunMidis, type ScaleId } from './scales';
import { getChord, shapeToMidis, type ChordShape, type InstrumentTag } from './chords';

export type InstrumentScope = InstrumentTag | 'entrambe';

export interface ExerciseStep {
  readonly kind: 'note' | 'chord';
  readonly label: string;
  readonly midis: readonly number[];
  readonly positions: readonly FretPosition[];
  readonly chordId?: string;
}

export interface Exercise {
  readonly id: string;
  readonly title: string;
  readonly level: 1 | 2 | 3;
  readonly instrument: InstrumentScope;
  readonly bpm: number;
  readonly beatsPerStep: number;
  readonly focus: string;
  readonly description: string;
  readonly steps: readonly ExerciseStep[];
}

export interface CurriculumModule {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly exerciseIds: readonly string[];
}

export const MIN_BPM = 30;
export const MAX_BPM = 220;

function assertBpm(bpm: number): void {
  if (!Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) {
    throw new RangeError(`BPM non valido: ${bpm}`);
  }
}

function stringName(tuning: Tuning, stringIndex: number): string {
  return `${guitarStringNumber(stringIndex)}ª`;
}

/** Step di nota con posizione esplicita sulla tastiera. */
function noteAt(tuning: Tuning, stringIndex: number, fret: number): ExerciseStep {
  const midi = tuning.strings[stringIndex] + fret;
  return {
    kind: 'note',
    label: `${midiToLabel(midi)} · ${stringName(tuning, stringIndex)}`,
    midis: [midi],
    positions: [{ string: stringIndex, fret }],
  };
}

/** Step di nota cercando la posizione più comoda. */
function noteFor(tuning: Tuning, midi: number, maxFret = 12): ExerciseStep {
  const position = findFingering(tuning, midi, 0, maxFret);
  if (!position) throw new Error(`Nota non suonabile: ${midiToLabel(midi)}`);
  return {
    kind: 'note',
    label: `${midiToLabel(midi)} · ${stringName(tuning, position.string)}`,
    midis: [midi],
    positions: [position],
  };
}

function chordStep(chordId: string, tuning: Tuning): ExerciseStep {
  const chord = getChord(chordId);
  if (!chord) throw new Error(`Accordo sconosciuto: ${chordId}`);
  const positions = chordPositions(chord);
  return {
    kind: 'chord',
    label: chord.name,
    midis: shapeToMidis(chord, tuning),
    positions,
    chordId: chord.id,
  };
}

function chordPositions(chord: ChordShape): FretPosition[] {
  const positions: FretPosition[] = [];
  chord.frets.forEach((fret, stringIndex) => {
    if (fret >= 0) positions.push({ string: stringIndex, fret });
  });
  return positions;
}

function scaleSteps(tuning: Tuning, scaleId: ScaleId, rootMidi: number): ExerciseStep[] {
  return scaleRunMidis(scaleId, rootMidi, 1, true).map((midi) => noteFor(tuning, midi));
}

function spiderSteps(tuning: Tuning, startFret = 1): ExerciseStep[] {
  const steps: ExerciseStep[] = [];
  for (let stringIndex = 0; stringIndex < STRING_COUNT; stringIndex++) {
    for (let offset = 0; offset < 4; offset++) {
      steps.push(noteAt(tuning, stringIndex, startFret + offset));
    }
  }
  return steps;
}

function openStringSteps(tuning: Tuning): ExerciseStep[] {
  const ascending = Array.from({ length: STRING_COUNT }, (_, index) => noteAt(tuning, index, 0));
  const descending = [...ascending].reverse().slice(1);
  return [...ascending, ...descending];
}

function chordToneSteps(tuning: Tuning, chordId: string): ExerciseStep[] {
  const chord = getChord(chordId);
  if (!chord) throw new Error(`Accordo sconosciuto: ${chordId}`);
  const steps: ExerciseStep[] = [];
  chord.frets.forEach((fret, stringIndex) => {
    if (fret < 0) return;
    const midi = tuning.strings[stringIndex] + fret;
    steps.push({
      kind: 'note',
      label: `${midiToLabel(midi)} · ${stringName(tuning, stringIndex)}`,
      midis: [midi],
      positions: [{ string: stringIndex, fret }],
    });
  });
  return steps;
}

function alternatingChordSteps(tuning: Tuning, ids: readonly string[], repeats: number): ExerciseStep[] {
  const steps: ExerciseStep[] = [];
  for (let repeat = 0; repeat < repeats; repeat++) {
    for (const id of ids) steps.push(chordStep(id, tuning));
  }
  return steps;
}

/** Curricolo generato con l'accordatura indicata (standard nell'app). */
export function buildCurriculum(tuning: Tuning): Exercise[] {
  return [
    {
      id: 'corde-aperte',
      title: 'Corde a vuoto',
      level: 1,
      instrument: 'entrambe',
      bpm: 60,
      beatsPerStep: 1,
      focus: 'Suono pulito e plettrata regolare',
      description:
        'Suona le sei corde a vuoto in salita e in discesa, una per battito. Nessuna mano sinistra: ascolta la corda che ronza e correggi la pressione del plettro.',
      steps: openStringSteps(tuning),
    },
    {
      id: 'cromatica',
      title: 'Ragnatela cromatica',
      level: 2,
      instrument: 'entrambe',
      bpm: 60,
      beatsPerStep: 1,
      focus: 'Indipendenza delle dita',
      description:
        'Quattro tasti per corda (1-2-3-4) su tutte e sei le corde. Ogni dito resta a un tasto: si muovono le dita, non la mano. Alterna plettro giù/su.',
      steps: spiderSteps(tuning),
    },
    {
      id: 'cambio-em-am',
      title: 'Cambio Em ↔ Am',
      level: 1,
      instrument: 'entrambe',
      bpm: 60,
      beatsPerStep: 2,
      focus: 'Cambio di accordo',
      description:
        'Due battiti per accordo. Medio e anulare restano quasi fermi: cerca il cambio più corto possibile e lascia che le corde continuino a suonare.',
      steps: alternatingChordSteps(tuning, ['em', 'am'], 4),
    },
    {
      id: 'giro-g-c-d',
      title: 'Giro G · C · D',
      level: 2,
      instrument: 'entrambe',
      bpm: 70,
      beatsPerStep: 4,
      focus: 'Tenere il tempo',
      description:
        'Il giro più suonato della chitarra acustica: quattro battiti per accordo. Conta 1-2-3-4 ad alta voce mentre cambi.',
      steps: alternatingChordSteps(tuning, ['g', 'c', 'd', 'c'], 2),
    },
    {
      id: 'arpeggio-em',
      title: 'Arpeggio su Em',
      level: 2,
      instrument: 'entrambe',
      bpm: 70,
      beatsPerStep: 1,
      focus: 'Precisione nota per nota',
      description:
        'Le sei note di Em una alla volta, in salita e in discesa. Qui il microfono verifica ogni singola nota: perfetto per collegare diteggiatura e suono.',
      steps: [...chordToneSteps(tuning, 'em'), ...chordToneSteps(tuning, 'em').reverse().slice(1)],
    },
    {
      id: 'scala-do',
      title: 'Scala di Do maggiore',
      level: 2,
      instrument: 'entrambe',
      bpm: 70,
      beatsPerStep: 1,
      focus: 'Lettura della tastiera',
      description:
        'Una scala su una sola posizione, dalla 5ª corda alla 1ª. Dillo mentre lo suoni: Do Re Mi Fa Sol La Si Do.',
      steps: scaleSteps(tuning, 'maggiore', 48),
    },
    {
      id: 'pentatonica-la',
      title: 'Pentatonica di La minore',
      level: 2,
      instrument: 'entrambe',
      bpm: 72,
      beatsPerStep: 1,
      focus: 'Primo vocabolario per gli assoli',
      description:
        'Sei note, nessun semitono “duro”: è la scala con cui si improvvisa su quasi tutto il rock. Suona in modo legato, senza strappi.',
      steps: scaleSteps(tuning, 'pentatonica-minore', 45),
    },
    {
      id: 'blues-la',
      title: 'Blues di La',
      level: 3,
      instrument: 'elettrica',
      bpm: 80,
      beatsPerStep: 1,
      focus: 'Blue note e bending',
      description:
        'Pentatonica minore più la blue note (Re#/Mib). Su elettrica prova a raggiungere la blue note con un bending di mezzo tono dal Re.',
      steps: scaleSteps(tuning, 'blues', 45),
    },
    {
      id: 'power-chords',
      title: 'Power chord E5 · A5 · D5',
      level: 2,
      instrument: 'elettrica',
      bpm: 80,
      beatsPerStep: 4,
      focus: 'Palm mute e ritmo',
      description:
        'Quattro battiti per accordo, plettro deciso. Smorza le corde con il palmo fra un colpo e l’altro: il riff nasce dal silenzio, non dal volume.',
      steps: alternatingChordSteps(tuning, ['e5', 'a5', 'd5', 'e5'], 2),
    },
    {
      id: 'barre-fa',
      title: 'Barré di Fa: tenuta',
      level: 3,
      instrument: 'entrambe',
      bpm: 50,
      beatsPerStep: 2,
      focus: 'Forza e rilassamento',
      description:
        'Tieni il barré per otto battiti senza irrigidire il polso. Se le corde acute ronzano, avvicina l’indice al tasto e porta il pollice verso il centro del manico.',
      steps: alternatingChordSteps(tuning, ['f'], 4),
    },
  ];
}

export function buildModules(): CurriculumModule[] {
  return [
    {
      id: 'fondamenta',
      title: 'Fondamenta',
      summary: 'Plettro, dita e primi cambi di accordo.',
      exerciseIds: ['corde-aperte', 'cromatica', 'cambio-em-am'],
    },
    {
      id: 'giri',
      title: 'Giri e arpeggi',
      summary: 'Suonare accordi insieme, non uno alla volta.',
      exerciseIds: ['giro-g-c-d', 'arpeggio-em'],
    },
    {
      id: 'scale',
      title: 'Scale e melodia',
      summary: 'Dalla scala alla frase musicale.',
      exerciseIds: ['scala-do', 'pentatonica-la', 'blues-la'],
    },
    {
      id: 'elettrica',
      title: 'Elettrica',
      summary: 'Power chord, barré e suono amplificato.',
      exerciseIds: ['power-chords', 'barre-fa'],
    },
  ];
}

export interface TimedStep {
  readonly step: ExerciseStep;
  readonly index: number;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface ExerciseTimeline {
  readonly steps: readonly TimedStep[];
  readonly beatMs: number;
  readonly stepMs: number;
  readonly totalMs: number;
}

/** Colloca gli step sulla griglia temporale del metronomo. */
export function buildTimeline(exercise: Exercise, bpm: number = exercise.bpm): ExerciseTimeline {
  assertBpm(bpm);
  const beatMs = 60000 / bpm;
  const stepMs = beatMs * exercise.beatsPerStep;
  const steps: TimedStep[] = exercise.steps.map((step, index) => ({
    step,
    index,
    startMs: index * stepMs,
    durationMs: stepMs,
  }));
  return { steps, beatMs, stepMs, totalMs: steps.length * stepMs };
}

/** Cerca un esercizio nel curricolo corrente. */
export function findExercise(exercises: readonly Exercise[], id: string): Exercise | undefined {
  return exercises.find((exercise) => exercise.id === id);
}
