/**
 * Matematica di base delle altezze.
 * Tutto il resto dell'app (accordatore, tastiera, punteggi) dipende da qui,
 * quindi queste funzioni restano pure e senza dipendenze dal browser.
 */

export const A4_MIDI = 69;
export const A4_FREQUENCY = 440;
export const SEMITONES_PER_OCTAVE = 12;

const NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export type Accidental = 'sharp' | 'flat';

/** Frequenza in Hz del MIDI indicato (temperamento equabile, La4 = 440 Hz). */
export function midiToFrequency(midi: number): number {
  return A4_FREQUENCY * Math.pow(2, (midi - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

/** MIDI frazionario corrispondente a una frequenza. Lancia per input non validi. */
export function frequencyToMidi(frequency: number): number {
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new RangeError(`Frequenza non valida: ${frequency}`);
  }
  return A4_MIDI + SEMITONES_PER_OCTAVE * Math.log2(frequency / A4_FREQUENCY);
}

/** Differenza in centesimi fra una frequenza e la sua intonazione target. */
export function centsOff(frequency: number, targetMidi: number): number {
  return SEMITONES_PER_OCTAVE * 100 * Math.log2(frequency / midiToFrequency(targetMidi));
}

export interface PitchEstimate {
  /** MIDI intero più vicino. */
  midi: number;
  /** Scostamento in centesimi dal MIDI intero (−50…+50). */
  cents: number;
  /** MIDI frazionario, utile per misure fini. */
  exactMidi: number;
}

/** Nota più vicina a una frequenza, con scarto in centesimi. */
export function nearestPitch(frequency: number): PitchEstimate {
  const exactMidi = frequencyToMidi(frequency);
  const midi = Math.round(exactMidi);
  return { midi, cents: Math.round((exactMidi - midi) * 100), exactMidi };
}

/** Classe di altezza 0…11 (0 = C) anche per MIDI negativi. */
export function pitchClass(midi: number): number {
  const pc = Math.round(midi) % SEMITONES_PER_OCTAVE;
  return pc < 0 ? pc + SEMITONES_PER_OCTAVE : pc;
}

/** Ottava scientifica: MIDI 60 = C4. */
export function octaveOf(midi: number): number {
  return Math.floor(midi / SEMITONES_PER_OCTAVE) - 1;
}

export function midiToNoteName(midi: number, accidental: Accidental = 'sharp'): string {
  const table = accidental === 'sharp' ? NAMES_SHARP : NAMES_FLAT;
  return table[pitchClass(midi)];
}

/** Etichetta completa, es. 40 → "E2", 61 → "C#4". */
export function midiToLabel(midi: number, accidental: Accidental = 'sharp'): string {
  return `${midiToNoteName(midi, accidental)}${octaveOf(midi)}`;
}

/** Nome nota → classe di altezza, oppure null se non riconosciuto. */
export function noteNameToPitchClass(name: string): number | null {
  const normalized = name.trim().replace('♯', '#').replace('♭', 'b');
  const sharpIndex = NAMES_SHARP.findIndex((n) => n.toLowerCase() === normalized.toLowerCase());
  if (sharpIndex >= 0) return sharpIndex;
  const flatIndex = NAMES_FLAT.findIndex((n) => n.toLowerCase() === normalized.toLowerCase());
  return flatIndex >= 0 ? flatIndex : null;
}

/** Escala cromatica a partire da un MIDI, utile per esercizi e diagnostica. */
export function chromaticRange(startMidi: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Numero di note non valido: ${count}`);
  }
  return Array.from({ length: count }, (_, i) => startMidi + i);
}
