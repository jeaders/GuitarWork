/**
 * Giri armonici per il play-along.
 *
 * Come il curricolo, anche il giro è un DATO: la base audio, il grafico a
 * battute e la valutazione derivano tutti da qui. `chords` contiene un accordo
 * per battuta (ripetuto `barsPerChord` volte).
 */

import { getChord, type InstrumentTag } from './chords';
import type { ScaleId } from './scales';

export type BackingFeel = 'strum' | 'ballad' | 'power';

export interface ProgressionScale {
  readonly id: ScaleId;
  readonly rootPc: number;
  readonly label: string;
}

export interface Progression {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly feel: BackingFeel;
  readonly instrument: InstrumentTag | 'entrambe';
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Quante battute dura ogni accordo della lista. */
  readonly barsPerChord: number;
  readonly chords: readonly string[];
  /** Scala suggerita per improvvisare sulla base. */
  readonly scale?: ProgressionScale;
  readonly tip: string;
}

export const PROGRESSION_MIN_BPM = 40;
export const PROGRESSION_MAX_BPM = 180;

export const PROGRESSIONS: readonly Progression[] = [
  {
    id: 'giro-g-c-d',
    title: 'Giro pop G · C · D',
    subtitle: 'Il giro più suonato, in Sol',
    feel: 'strum',
    instrument: 'entrambe',
    bpm: 72,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['g', 'c', 'd', 'c'],
    tip: 'Cambia sull’1 di ogni battuta. Se anticipi o ritardi, il giro “zoppica” anche se gli accordi sono giusti.',
  },
  {
    id: 'em-c-g-d',
    title: 'Em · C · G · D',
    subtitle: 'Ballad in Em, effetto “crescendo”',
    feel: 'ballad',
    instrument: 'entrambe',
    bpm: 76,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['em', 'c', 'g', 'd'],
    tip: 'Parti piano sulla prima battuta e cresci: la dinamica è metà del risultato.',
  },
  {
    id: 'am-f-c-g',
    title: 'Am · F · C · G',
    subtitle: 'Pop malinconico, barré incluso',
    feel: 'ballad',
    instrument: 'acustica',
    bpm: 70,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['am', 'f', 'c', 'g'],
    scale: { id: 'pentatonica-minore', rootPc: 9, label: 'La minore pentatonica' },
    tip: 'Il Fa barré dura un battito intero: prepara la mano durante il La minore.',
  },
  {
    id: 'blues-12',
    title: 'Blues 12 battute in La',
    subtitle: 'La struttura che regge tutto il genere',
    feel: 'strum',
    instrument: 'elettrica',
    bpm: 92,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['a7', 'a7', 'a7', 'a7', 'd7', 'd7', 'a7', 'a7', 'e7', 'd7', 'a7', 'e7'],
    scale: { id: 'pentatonica-minore', rootPc: 9, label: 'La minore pentatonica' },
    tip: 'Conta fino a 12: nelle ultime quattro battute il giro “si gira” (E7 · D7 · A7 · E7).',
  },
  {
    id: 'power-e5-a5-d5',
    title: 'Power chord E5 · A5 · D5',
    subtitle: 'Riff elettrico con plettrata in ottavi',
    feel: 'power',
    instrument: 'elettrica',
    bpm: 104,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['e5', 'a5', 'd5', 'a5'],
    tip: 'Smorza col palmo fra un colpo e l’altro: il riff vive di spazi vuoti, non di distorsione.',
  },
  {
    id: 'jam-la',
    title: 'Jam in La minore',
    subtitle: 'Vamp Am7 · F · G per improvvisare',
    feel: 'ballad',
    instrument: 'entrambe',
    bpm: 80,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['am7', 'am7', 'f', 'g'],
    scale: { id: 'pentatonica-minore', rootPc: 9, label: 'La minore pentatonica' },
    tip: 'Suona la mappa della scala: non esistono note sbagliate finché resti nelle cinque della pentatonica.',
  },
  {
    id: 'jam-mi',
    title: 'Jam in Mi minore',
    subtitle: 'Vamp Em7 · C · G · D',
    feel: 'ballad',
    instrument: 'entrambe',
    bpm: 84,
    beatsPerBar: 4,
    barsPerChord: 1,
    chords: ['em7', 'c', 'g', 'd'],
    scale: { id: 'minore-naturale', rootPc: 4, label: 'Mi minore naturale' },
    tip: 'Prova a chiudere le frasi sulla nota Mi (corda 1 a vuoto o 2° tasto della 4ª).',
  },
];

export function getProgression(id: string): Progression | undefined {
  return PROGRESSIONS.find((progression) => progression.id === id);
}

/** Durata di una battuta in millisecondi. */
export function barMs(progression: Progression, bpm: number): number {
  if (!Number.isFinite(bpm) || bpm < PROGRESSION_MIN_BPM || bpm > PROGRESSION_MAX_BPM) {
    throw new RangeError(`BPM fuori range per il play-along: ${bpm}`);
  }
  return (60000 / bpm) * progression.beatsPerBar;
}

/** Battute totali di un giro completo. */
export function barsPerLoop(progression: Progression): number {
  return progression.chords.length * progression.barsPerChord;
}

/** Durata di un giro completo in millisecondi. */
export function loopMs(progression: Progression, bpm: number): number {
  return barMs(progression, bpm) * barsPerLoop(progression);
}

/** Accordi del giro, con l'indice di battuta che ricomincia da capo. */
export function chordIdAtBar(progression: Progression, barIndex: number): string {
  if (!Number.isInteger(barIndex) || barIndex < 0) {
    throw new RangeError(`Indice battuta non valido: ${barIndex}`);
  }
  const slot = Math.floor(barIndex / progression.barsPerChord) % progression.chords.length;
  return progression.chords[slot];
}

/** Verifica che tutti gli accordi citati esistano nella libreria. */
export function validateProgression(progression: Progression): string[] {
  const problems: string[] = [];
  if (progression.chords.length === 0) problems.push(`"${progression.id}": nessun accordo`);
  for (const chordId of progression.chords) {
    if (!getChord(chordId)) problems.push(`"${progression.id}": accordo sconosciuto "${chordId}"`);
  }
  if (progression.beatsPerBar < 2 || progression.beatsPerBar > 12) {
    problems.push(`"${progression.id}": battute non valide (${progression.beatsPerBar})`);
  }
  if (progression.barsPerChord < 1) problems.push(`"${progression.id}": barsPerChord < 1`);
  return problems;
}
