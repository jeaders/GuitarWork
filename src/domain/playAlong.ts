/**
 * Valutazione del play-along: non nota per nota, ma battuta per battuta.
 *
 * Regola dichiarata: una battuta è "suonata" se il microfono ha rilevato
 * almeno `minOnsets` attacchi e almeno il 60% di questi appartiene
 * all'accordo della battuta. È più tollerante del punteggio nota-per-nota
 * perché qui conta tenere il giro, non la perfezione di ogni corda.
 */

import { getChord, shapeToMidis } from './chords';
import { pitchClass } from './pitch';
import type { Tuning } from './fretboard';
import { barMs, barsPerLoop, chordIdAtBar, type Progression } from './progressions';
import {
  SCORE_WEIGHTS,
  gradeLabel,
  starsForScore,
  timingScoreFrom,
  type Detection,
} from './scoring';

export const PLAY_ALONG_RULES = {
  minOnsets: 2,
  chordToneRatio: 0.6,
} as const;

export interface BarTarget {
  /** Indice progressivo dall'inizio della sessione (continua tra i giri). */
  readonly index: number;
  readonly chordId: string;
  readonly label: string;
  readonly midis: readonly number[];
  readonly startMs: number;
  readonly endMs: number;
}

export interface BarResult {
  readonly index: number;
  readonly chordId: string;
  readonly label: string;
  readonly chordToneOnsets: number;
  readonly totalOnsets: number;
  readonly matched: boolean;
}

export interface PlayAlongReport {
  readonly bars: readonly BarResult[];
  readonly matchedBars: number;
  readonly totalBars: number;
  readonly accuracyPct: number;
  readonly timingScore: number;
  readonly meanBeatOffsetMs: number | null;
  readonly totalScore: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly grade: string;
  readonly extraDetections: number;
}

/** Battute completate in base al tempo trascorso (quelle parziali non contano). */
export function completedBars(elapsedMs: number, barDurationMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (!Number.isFinite(barDurationMs) || barDurationMs <= 0) return 0;
  return Math.floor(elapsedMs / barDurationMs);
}

/** Bersagli per le prime `bars` battute, con l'accordo giusto a ogni giro. */
export function targetsForBars(
  progression: Progression,
  tuning: Tuning,
  bpm: number,
  bars: number,
): BarTarget[] {
  const duration = barMs(progression, bpm);
  const targets: BarTarget[] = [];
  for (let index = 0; index < bars; index++) {
    const chordId = chordIdAtBar(progression, index);
    const chord = getChord(chordId);
    if (!chord) throw new Error(`Accordo sconosciuto nel giro: ${chordId}`);
    targets.push({
      index,
      chordId,
      label: chord.name,
      midis: shapeToMidis(chord, tuning),
      startMs: index * duration,
      endMs: (index + 1) * duration,
    });
  }
  return targets;
}

export interface PlayAlongOptions {
  readonly beatMs: number;
  readonly minOnsets?: number;
  readonly chordToneRatio?: number;
}

export function evaluatePlayAlong(
  targets: readonly BarTarget[],
  detections: readonly Detection[],
  options: PlayAlongOptions,
): PlayAlongReport {
  const minOnsets = options.minOnsets ?? PLAY_ALONG_RULES.minOnsets;
  const ratio = options.chordToneRatio ?? PLAY_ALONG_RULES.chordToneRatio;
  const beatMs = Number.isFinite(options.beatMs) && options.beatMs > 0 ? options.beatMs : 500;

  const inRange = (timeMs: number) =>
    targets.some((target) => timeMs >= target.startMs && timeMs < target.endMs);

  const bars: BarResult[] = targets.map((target) => {
    const classes = new Set(target.midis.map((midi) => pitchClass(midi)));
    const inBar = detections.filter(
      (detection) => detection.timeMs >= target.startMs && detection.timeMs < target.endMs,
    );
    const chordTones = inBar.filter((detection) => classes.has(pitchClass(detection.midi)));
    const matched =
      chordTones.length >= minOnsets &&
      chordTones.length >= Math.ceil(inBar.length * ratio);
    return {
      index: target.index,
      chordId: target.chordId,
      label: target.label,
      chordToneOnsets: chordTones.length,
      totalOnsets: inBar.length,
      matched,
    };
  });

  const matchedBars = bars.filter((bar) => bar.matched).length;
  const accuracyPct = bars.length === 0 ? 0 : Math.round((matchedBars / bars.length) * 100);

  const beatOffsets: number[] = [];
  for (const target of targets) {
    const result = bars[target.index];
    if (!result.matched) continue;
    const classes = new Set(target.midis.map((midi) => pitchClass(midi)));
    for (const detection of detections) {
      if (detection.timeMs < target.startMs || detection.timeMs >= target.endMs) continue;
      if (!classes.has(pitchClass(detection.midi))) continue;
      const relative = detection.timeMs - target.startMs;
      const nearestBeat = Math.round(relative / beatMs) * beatMs;
      beatOffsets.push(Math.abs(relative - nearestBeat));
    }
  }

  const meanBeatOffsetMs =
    beatOffsets.length === 0
      ? null
      : Math.round(beatOffsets.reduce((sum, offset) => sum + offset, 0) / beatOffsets.length);
  const timingScore = timingScoreFrom(meanBeatOffsetMs);
  const totalScore =
    bars.length === 0
      ? 0
      : Math.round(SCORE_WEIGHTS.pitch * accuracyPct + SCORE_WEIGHTS.timing * timingScore);
  const extraDetections = detections.filter((detection) => !inRange(detection.timeMs)).length;

  return {
    bars,
    matchedBars,
    totalBars: bars.length,
    accuracyPct,
    timingScore,
    meanBeatOffsetMs,
    totalScore,
    stars: starsForScore(totalScore),
    grade: gradeLabel(totalScore),
    extraDetections,
  };
}

/** Numero di giri completi contenuti nelle battute suonate. */
export function loopsFromBars(progression: Progression, bars: number): number {
  return Math.floor(bars / barsPerLoop(progression));
}

/** Riepilogo testuale delle battute da rifare. */
export function describeFailedBars(report: PlayAlongReport, limit = 6): string[] {
  return report.bars
    .filter((bar) => !bar.matched)
    .slice(0, limit)
    .map((bar) => `battuta ${bar.index + 1} (${bar.label})`);
}
