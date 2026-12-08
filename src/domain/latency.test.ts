import { describe, expect, it } from 'vitest';
import { applyLatencyOffset, scorePerformance, type Detection, type TimedNote } from './scoring';

const notes: TimedNote[] = [
  { label: 'E2', midis: [40], startMs: 0, durationMs: 1000, octaveSensitive: true },
  { label: 'F2', midis: [41], startMs: 1000, durationMs: 1000, octaveSensitive: true },
  { label: 'G2', midis: [43], startMs: 2000, durationMs: 1000, octaveSensitive: true },
];

function late(offsetMs: number): Detection[] {
  return [40, 41, 43].map((midi, index) => ({
    midi,
    timeMs: index * 1000 + offsetMs,
    confidence: 0.9,
  }));
}

describe('applyLatencyOffset', () => {
  it('non cambia nulla con offset zero', () => {
    const detections = late(0);
    const shifted = applyLatencyOffset(detections, 0);
    expect(shifted).toEqual(detections);
    expect(shifted).not.toBe(detections);
  });

  it('anticipa le rilevazioni di un offset positivo', () => {
    const shifted = applyLatencyOffset(late(200), 200);
    expect(shifted.map((detection) => detection.timeMs)).toEqual([0, 1000, 2000]);
  });

  it('accetta offset negativi e li applica', () => {
    const shifted = applyLatencyOffset(late(0), -100);
    expect(shifted.map((detection) => detection.timeMs)).toEqual([100, 1100, 2100]);
  });

  it('limita l’offset a ±400 ms', () => {
    const shifted = applyLatencyOffset(late(0), 9999);
    expect(shifted[0].timeMs).toBe(-400);
    expect(applyLatencyOffset(late(0), -9999)[0].timeMs).toBe(400);
  });

  it('ignora valori non numerici', () => {
    const shifted = applyLatencyOffset(late(50), Number.NaN);
    expect(shifted[0].timeMs).toBe(50);
  });

  it('migliora il punteggio quando compensa un ritardo reale', () => {
    const raw = scorePerformance(notes, late(180), { timingWindowMs: 250 });
    const compensated = scorePerformance(notes, applyLatencyOffset(late(180), 180), {
      timingWindowMs: 250,
    });
    expect(raw.timingScore).toBeLessThan(compensated.timingScore);
    expect(compensated.timingScore).toBe(100);
    expect(compensated.hits).toBe(raw.hits);
  });

  it('peggiora il punteggio se compensa un ritardo inesistente', () => {
    const raw = scorePerformance(notes, late(0), { timingWindowMs: 250 });
    const wrong = scorePerformance(notes, applyLatencyOffset(late(0), 200), {
      timingWindowMs: 250,
    });
    expect(raw.totalScore).toBeGreaterThan(wrong.totalScore);
  });
});
