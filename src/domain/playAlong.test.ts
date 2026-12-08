import { describe, expect, it } from 'vitest';
import {
  completedBars,
  describeFailedBars,
  evaluatePlayAlong,
  loopsFromBars,
  targetsForBars,
  type BarTarget,
} from './playAlong';
import { getProgression } from './progressions';
import { STANDARD_TUNING } from './fretboard';
import { pitchClass } from './pitch';
import type { Detection } from './scoring';

const progression = getProgression('giro-g-c-d');
if (!progression) throw new Error('giro mancante');
const BPM = 60;
const BEAT_MS = 1000;
const targets = targetsForBars(progression, STANDARD_TUNING, BPM, 4);

function onBeats(target: BarTarget, midi = target.midis[0]): Detection[] {
  return [0, 1, 2, 3].map((beat) => ({
    midi,
    timeMs: target.startMs + beat * BEAT_MS,
    confidence: 0.95,
  }));
}

function perfect(targets: readonly BarTarget[]): Detection[] {
  return targets.flatMap((target) => onBeats(target));
}

describe('playAlong', () => {
  it('costruisce una battuta per accordo con le note giuste', () => {
    expect(targets).toHaveLength(4);
    expect(targets[0].label).toBe('G');
    expect(targets[0].startMs).toBe(0);
    expect(targets[0].endMs).toBe(4000);
    expect(targets[1].label).toBe('C');
    expect(targets[3].startMs).toBe(12000);
    expect(targets[0].midis.length).toBeGreaterThan(2);
  });

  it('ricalcola l’accordo quando il giro ricomincia', () => {
    const six = targetsForBars(progression, STANDARD_TUNING, BPM, 6);
    expect(six[4].chordId).toBe('g');
    expect(six[5].chordId).toBe('c');
    expect(six[4].startMs).toBe(16000);
  });

  it('una esecuzione a tempo vale 100', () => {
    const report = evaluatePlayAlong(targets, perfect(targets), { beatMs: BEAT_MS });
    expect(report.matchedBars).toBe(4);
    expect(report.accuracyPct).toBe(100);
    expect(report.timingScore).toBe(100);
    expect(report.meanBeatOffsetMs).toBe(0);
    expect(report.totalScore).toBe(100);
    expect(report.stars).toBe(3);
    expect(report.grade).toBe('Ottimo');
    expect(report.extraDetections).toBe(0);
  });

  it('penalizza una battuta senza note', () => {
    const detections = perfect(targets).filter(
      (detection) => detection.timeMs < 8000 || detection.timeMs >= 12000,
    );
    const report = evaluatePlayAlong(targets, detections, { beatMs: BEAT_MS });
    expect(report.matchedBars).toBe(3);
    expect(report.accuracyPct).toBe(75);
    expect(report.bars[2].matched).toBe(false);
    expect(describeFailedBars(report)).toEqual(['battuta 3 (D)']);
  });

  it('richiede almeno due attacchi per battuta', () => {
    const detections = [targets[0], ...targets.slice(1)].flatMap((target, index) =>
      index === 0
        ? [{ midi: target.midis[0], timeMs: 500, confidence: 0.9 }]
        : onBeats(target),
    );
    const report = evaluatePlayAlong(targets, detections, { beatMs: BEAT_MS });
    expect(report.bars[0].chordToneOnsets).toBe(1);
    expect(report.bars[0].matched).toBe(false);
  });

  it('richiede che la maggioranza degli attacchi sia dell’accordo', () => {
    const wrongPcMidi = (() => {
      const classes = new Set(targets[0].midis.map((midi) => pitchClass(midi)));
      for (let midi = 40; midi < 90; midi++) if (!classes.has(pitchClass(midi))) return midi;
      throw new Error('nessuna nota esterna trovata');
    })();
    const detections: Detection[] = [
      { midi: targets[0].midis[0], timeMs: 0, confidence: 0.9 },
      { midi: wrongPcMidi, timeMs: 1000, confidence: 0.9 },
      ...onBeats(targets[1]),
      ...onBeats(targets[2]),
      ...onBeats(targets[3]),
    ];
    const report = evaluatePlayAlong(targets, detections, { beatMs: BEAT_MS });
    expect(report.bars[0].chordToneOnsets).toBe(1);
    expect(report.bars[0].totalOnsets).toBe(2);
    expect(report.bars[0].matched).toBe(false);
  });

  it('misura lo scarto dal battito', () => {
    const detections = targets.flatMap((target) =>
      [0, 1, 2, 3].map((beat) => ({
        midi: target.midis[0],
        timeMs: target.startMs + beat * BEAT_MS + 120,
        confidence: 0.9,
      })),
    );
    const report = evaluatePlayAlong(targets, detections, { beatMs: BEAT_MS });
    expect(report.meanBeatOffsetMs).toBe(120);
    expect(report.timingScore).toBe(82);
    expect(report.totalScore).toBe(95);
  });

  it('conta le rilevazioni fuori dal giro come extra', () => {
    const detections = [
      { midi: 40, timeMs: -500, confidence: 0.9 },
      ...perfect(targets),
      { midi: 40, timeMs: 999_999, confidence: 0.9 },
    ];
    const report = evaluatePlayAlong(targets, detections, { beatMs: BEAT_MS });
    expect(report.extraDetections).toBe(2);
    expect(report.accuracyPct).toBe(100);
  });

  it('conta le battute completate, non quella in corso', () => {
    expect(completedBars(0, 4000)).toBe(0);
    expect(completedBars(3999, 4000)).toBe(0);
    expect(completedBars(4000, 4000)).toBe(1);
    expect(completedBars(4001, 4000)).toBe(1);
    expect(completedBars(-100, 4000)).toBe(0);
    expect(completedBars(16000, 4000)).toBe(4);
    expect(completedBars(16000, 0)).toBe(0);
  });

  it('calcola i giri completati', () => {
    expect(loopsFromBars(progression, 3)).toBe(0);
    expect(loopsFromBars(progression, 4)).toBe(1);
    expect(loopsFromBars(progression, 9)).toBe(2);
  });

  it('non si rompe con una sola battuta o senza dati', () => {
    const single = evaluatePlayAlong([targets[0]], onBeats(targets[0]), { beatMs: BEAT_MS });
    expect(single.totalBars).toBe(1);
    expect(single.accuracyPct).toBe(100);

    const empty = evaluatePlayAlong([], [], { beatMs: BEAT_MS });
    expect(empty.totalScore).toBe(0);
    expect(empty.accuracyPct).toBe(0);
    expect(empty.meanBeatOffsetMs).toBeNull();
  });

  it('usa un beat di fallback se il valore non è valido', () => {
    const report = evaluatePlayAlong(targets, perfect(targets), { beatMs: 0 });
    expect(report.accuracyPct).toBe(100);
    expect(report.timingScore).toBe(100);
  });
});
