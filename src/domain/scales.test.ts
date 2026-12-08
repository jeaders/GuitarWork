import { describe, expect, it } from 'vitest';
import {
  SCALES,
  getScale,
  isScaleId,
  scalePitchClasses,
  scalePositions,
  scaleRunMidis,
} from './scales';
import { STANDARD_TUNING } from './fretboard';
import { pitchClass } from './pitch';

describe('scales', () => {
  it('genera la scala maggiore di Do su una posizione', () => {
    expect(scaleRunMidis('maggiore', 48)).toEqual([48, 50, 52, 53, 55, 57, 59, 60]);
  });

  it('genera la pentatonica minore di La', () => {
    expect(scaleRunMidis('pentatonica-minore', 45)).toEqual([45, 48, 50, 52, 55, 57]);
  });

  it('la scala blues aggiunge la blue note', () => {
    expect(scaleRunMidis('blues', 45)).toEqual([45, 48, 50, 51, 52, 55, 57]);
  });

  it('gestisce più ottave e l’opzione senza nota di chiusura', () => {
    expect(scaleRunMidis('maggiore', 48, 2)).toHaveLength(15);
    expect(scaleRunMidis('maggiore', 48, 2)).toContain(72);
    expect(scaleRunMidis('maggiore', 48, 1, false)).toHaveLength(7);
    expect(() => scaleRunMidis('maggiore', 48, 0)).toThrow(RangeError);
  });

  it('espone le classi di altezza della scala', () => {
    expect([...scalePitchClasses('maggiore', 0)].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect([...scalePitchClasses('pentatonica-minore', 9)].sort((a, b) => a - b)).toEqual([0, 2, 4, 7, 9]);
  });

  it('mappa la scala sulla tastiera solo su note appartenenti alla scala', () => {
    const positions = scalePositions(STANDARD_TUNING, 'pentatonica-minore', 9, 0, 12);
    expect(positions.length).toBeGreaterThan(10);
    const classes = scalePitchClasses('pentatonica-minore', 9);
    for (const position of positions) {
      const midi = STANDARD_TUNING.strings[position.string] + position.fret;
      expect(classes.has(pitchClass(midi))).toBe(true);
      expect(position.fret).toBeGreaterThanOrEqual(0);
      expect(position.fret).toBeLessThanOrEqual(12);
    }
    expect(scalePositions(STANDARD_TUNING, 'pentatonica-minore', 9, 5, 5).every((p) => p.fret === 5)).toBe(true);
    expect(() => scalePositions(STANDARD_TUNING, 'maggiore', 0, 8, 3)).toThrow(RangeError);
  });

  it('valida gli id delle scale', () => {
    expect(isScaleId('blues')).toBe(true);
    expect(isScaleId('locria')).toBe(false);
    expect(Object.keys(SCALES)).toHaveLength(5);
    expect(getScale('maggiore').intervals).toHaveLength(7);
  });
});
