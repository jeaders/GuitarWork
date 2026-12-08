import { describe, expect, it } from 'vitest';
import { mulberry32, renderPluckSamples } from './synth';
import { detectPitch, rms } from './pitchDetector';

const SAMPLE_RATE = 44100;

describe('renderPluckSamples', () => {
  it('è deterministico con lo stesso seed', () => {
    const first = renderPluckSamples(SAMPLE_RATE, 64, { timbre: 'acustica', seed: 7 });
    const second = renderPluckSamples(SAMPLE_RATE, 64, { timbre: 'acustica', seed: 7 });
    expect(first.length).toBe(second.length);
    expect(Array.from(first.slice(0, 512))).toEqual(Array.from(second.slice(0, 512)));
  });

  it('produce un segnale normalizzato e non silenzioso', () => {
    const samples = renderPluckSamples(SAMPLE_RATE, 57, { timbre: 'acustica' });
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(peak).toBeCloseTo(0.9, 2);
    expect(rms(samples)).toBeGreaterThan(0.01);
  });

  it('decade nel tempo', () => {
    const samples = renderPluckSamples(SAMPLE_RATE, 57, { timbre: 'acustica' });
    const early = rms(samples.subarray(4410, 8410));
    const lateStart = Math.floor(SAMPLE_RATE * 1.8);
    const late = rms(samples.subarray(lateStart, lateStart + 4000));
    expect(late).toBeLessThan(early / 8);
  });

  it('rispetta la durata richiesta', () => {
    const samples = renderPluckSamples(SAMPLE_RATE, 60, { timbre: 'elettrica', durationSec: 1 });
    expect(samples.length).toBe(SAMPLE_RATE);
  });

  it('a parità di durata l’elettrica sostiene più a lungo', () => {
    const options = { durationSec: 2.2, seed: 5 } as const;
    const acoustic = renderPluckSamples(SAMPLE_RATE, 57, { ...options, timbre: 'acustica' });
    const electric = renderPluckSamples(SAMPLE_RATE, 57, { ...options, timbre: 'elettrica' });
    const start = Math.floor(SAMPLE_RATE * 1.5);
    const acousticWindow = rms(acoustic.subarray(start, start + 3000));
    const electricWindow = rms(electric.subarray(start, start + 3000));
    expect(electricWindow).toBeGreaterThan(acousticWindow * 1.5);
  });

  it('l’altezza percepita corrisponde al MIDI richiesto', () => {
    const samples = renderPluckSamples(SAMPLE_RATE, 57, { timbre: 'acustica' });
    const frame = detectPitch(samples.subarray(0, 8192), SAMPLE_RATE);
    expect(frame).not.toBeNull();
    const expected = 220;
    expect(Math.abs((frame as { frequency: number }).frequency - expected) / expected).toBeLessThan(0.03);
  });

  it('rifiuta parametri impossibili', () => {
    expect(() => renderPluckSamples(100, 60, { timbre: 'acustica' })).toThrow(RangeError);
    expect(() => renderPluckSamples(SAMPLE_RATE, 150, { timbre: 'acustica' })).toThrow(RangeError);
  });

  it('il PRNG è stabile e nel range [0, 1)', () => {
    const random = mulberry32(99);
    const values = Array.from({ length: 100 }, () => random());
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(values[0]).toBe(mulberry32(99)());
  });
});
