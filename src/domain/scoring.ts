/**
 * Motore di valutazione: confronta le note attese con quelle rilevate dal
 * microfono.
 *
 * Scelte esplicite:
 *  - finestra di tolleranza sul tempo configurabile (default: 45% del battito);
 *  - una rilevazione può essere usata una sola volta (matching uno-a-uno);
 *  - per gli accordi si confronta la classe di altezza (armonia), non il
 *    voicing completo: l'analisi polifonica non è affidabile con un
 *    autocorrelatore monofonico. Per le note singole si pretende l'ottava.
 */

import { midiToLabel, pitchClass } from './pitch';
import type { ExerciseTimeline } from './curriculum';

export interface TimedNote {
  readonly label: string;
  readonly midis: readonly number[];
  readonly startMs: number;
  readonly durationMs: number;
  /** true = l'ottava conta (note singole), false = basta la classe (accordi). */
  readonly octaveSensitive: boolean;
}

export interface Detection {
  readonly midi: number;
  /** Millisecondi dall'inizio dell'esercizio (dopo il count-in). */
  readonly timeMs: number;
  readonly confidence: number;
}

export type NoteStatus = 'hit' | 'wrong-pitch' | 'miss';

export interface NoteResult {
  readonly label: string;
  readonly status: NoteStatus;
  readonly offsetMs: number | null;
  readonly detectedMidi: number | null;
}

export interface PerformanceScore {
  readonly noteResults: readonly NoteResult[];
  readonly hits: number;
  readonly wrongPitches: number;
  readonly misses: number;
  readonly accuracyPct: number;
  readonly timingScore: number;
  readonly meanAbsOffsetMs: number | null;
  readonly totalScore: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly grade: string;
  readonly extraDetections: number;
}

export interface ScoreOptions {
  readonly timingWindowMs?: number;
  readonly pitchToleranceSemitones?: number;
}

export const TIMING = {
  /** Entro questa distanza il tempo è considerato perfetto. */
  perfectMs: 60,
  /** Oltre questa distanza il tempo vale zero. */
  zeroMs: 400,
} as const;

export const SCORE_WEIGHTS = { pitch: 0.7, timing: 0.3 } as const;

export function timingScoreFrom(meanAbsOffsetMs: number | null): number {
  if (meanAbsOffsetMs === null || !Number.isFinite(meanAbsOffsetMs)) return 0;
  if (meanAbsOffsetMs <= TIMING.perfectMs) return 100;
  if (meanAbsOffsetMs >= TIMING.zeroMs) return 0;
  const ratio = (meanAbsOffsetMs - TIMING.perfectMs) / (TIMING.zeroMs - TIMING.perfectMs);
  return Math.round(100 * (1 - ratio));
}

export function gradeLabel(score: number): string {
  if (score >= 95) return 'Ottimo';
  if (score >= 80) return 'Buono';
  if (score >= 60) return 'Sufficiente';
  return 'Da rivedere';
}

/** Stelle 0–3 da un punteggio 0–100 (soglie 60/80/95). */
export function starsForScore(score: number): 0 | 1 | 2 | 3 {
  if (score >= 95) return 3;
  if (score >= 80) return 2;
  if (score >= 60) return 1;
  return 0;
}

function matchesPitch(note: TimedNote, detection: Detection, tolerance: number): boolean {
  const classes = new Set(note.midis.map((midi) => pitchClass(midi)));
  if (!classes.has(pitchClass(detection.midi))) return false;
  if (!note.octaveSensitive) return true;
  return note.midis.some((midi) => Math.abs(midi - detection.midi) <= tolerance);
}

/** Limite simmetrico della compensazione di latenza, in millisecondi. */
export const LATENCY_LIMIT_MS = 400;

/**
 * Compensazione della latenza di ascolto.
 *
 * Un valore positivo indica che l'utente sente la base in ritardo (cuffie
 * Bluetooth, HDMI, scheda audio) e che quindi le note vengono rilevate più
 * tardi del reale: si sottrae l'offset prima di valutare il timing.
 * Il valore è espresso in millisecondi ed è limitato a ±400.
 */
export function applyLatencyOffset(
  detections: readonly Detection[],
  offsetMs: number,
): Detection[] {
  const offset = Number.isFinite(offsetMs)
    ? Math.max(-LATENCY_LIMIT_MS, Math.min(LATENCY_LIMIT_MS, Math.round(offsetMs)))
    : 0;
  if (offset === 0) return [...detections];
  return detections.map((detection) => ({ ...detection, timeMs: detection.timeMs - offset }));
}

/** Note attese con i tempi assoluti, pronte per il confronto con il microfono. */
export function expectedNotesFrom(timeline: ExerciseTimeline): TimedNote[] {
  return timeline.steps.map(({ step, startMs, durationMs }) => ({
    label: step.label,
    midis: step.midis,
    startMs,
    durationMs,
    octaveSensitive: step.kind === 'note',
  }));
}

/**
 * Valutazione deterministica. Pura: stessi input → stesso punteggio.
 * `detections` deve essere ordinato per tempo, ma l'algoritmo non lo richiede.
 */
export function scorePerformance(
  expected: readonly TimedNote[],
  detections: readonly Detection[],
  options: ScoreOptions = {},
): PerformanceScore {
  const windowMs = options.timingWindowMs ?? 200;
  const tolerance = options.pitchToleranceSemitones ?? 0;
  const used = new Set<number>();
  const noteResults: NoteResult[] = [];
  const offsets: number[] = [];
  let hits = 0;
  let wrongPitches = 0;

  for (const note of expected) {
    let bestIndex = -1;
    let bestOffset = Number.POSITIVE_INFINITY;
    for (let index = 0; index < detections.length; index++) {
      if (used.has(index)) continue;
      const detection = detections[index];
      const offset = detection.timeMs - note.startMs;
      if (Math.abs(offset) > windowMs) continue;
      if (!matchesPitch(note, detection, tolerance)) continue;
      if (Math.abs(offset) < Math.abs(bestOffset)) {
        bestOffset = offset;
        bestIndex = index;
      }
    }

    if (bestIndex >= 0) {
      used.add(bestIndex);
      hits += 1;
      offsets.push(bestOffset);
      noteResults.push({
        label: note.label,
        status: 'hit',
        offsetMs: Math.round(bestOffset),
        detectedMidi: detections[bestIndex].midi,
      });
      continue;
    }

    let wrongIndex = -1;
    let wrongOffset = Number.POSITIVE_INFINITY;
    for (let index = 0; index < detections.length; index++) {
      if (used.has(index)) continue;
      const offset = detections[index].timeMs - note.startMs;
      if (Math.abs(offset) > windowMs) continue;
      if (Math.abs(offset) < Math.abs(wrongOffset)) {
        wrongOffset = offset;
        wrongIndex = index;
      }
    }

    if (wrongIndex >= 0) {
      used.add(wrongIndex);
      wrongPitches += 1;
      noteResults.push({
        label: note.label,
        status: 'wrong-pitch',
        offsetMs: Math.round(wrongOffset),
        detectedMidi: detections[wrongIndex].midi,
      });
      continue;
    }

    noteResults.push({ label: note.label, status: 'miss', offsetMs: null, detectedMidi: null });
  }

  const misses = expected.length - hits - wrongPitches;
  const accuracyPct = expected.length === 0 ? 0 : Math.round((hits / expected.length) * 100);
  const meanAbsOffsetMs =
    offsets.length === 0
      ? null
      : Math.round(offsets.reduce((sum, offset) => sum + Math.abs(offset), 0) / offsets.length);
  const timingScore = timingScoreFrom(meanAbsOffsetMs);
  const totalScore =
    expected.length === 0
      ? 0
      : Math.round(SCORE_WEIGHTS.pitch * accuracyPct + SCORE_WEIGHTS.timing * timingScore);

  return {
    noteResults,
    hits,
    wrongPitches,
    misses,
    accuracyPct,
    timingScore,
    meanAbsOffsetMs,
    totalScore,
    stars: starsForScore(totalScore),
    grade: gradeLabel(totalScore),
    extraDetections: Math.max(0, detections.length - used.size),
  };
}

/** Suggerimento di BPM per la prossima seduta, basato sul punteggio. */
export function recommendedBpm(score: number, bpm: number): number {
  if (score < 70) return Math.max(40, Math.round(bpm * 0.85));
  if (score >= 92) return Math.min(208, bpm + 8);
  return bpm;
}

/** Riepilogo leggibile delle note sbagliate, per la UI. */
export function describeMisses(score: PerformanceScore): string[] {
  return score.noteResults
    .filter((result) => result.status === 'miss')
    .slice(0, 8)
    .map((result) => result.label);
}

export function describeWrongPitches(score: PerformanceScore): string[] {
  return score.noteResults
    .filter((result) => result.status === 'wrong-pitch')
    .slice(0, 8)
    .map((result) =>
      result.detectedMidi === null
        ? result.label
        : `${result.label} → ${midiToLabel(result.detectedMidi)}`,
    );
}
