import { describe, expect, it } from 'vitest';
import {
  centsOff,
  chromaticRange,
  frequencyToMidi,
  midiToFrequency,
  midiToLabel,
  midiToNoteName,
  nearestPitch,
  noteNameToPitchClass,
  octaveOf,
  pitchClass,
} from './pitch';

describe('pitch', () => {
  it('usa La4 = 440 Hz come riferimento', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 9);
    expect(midiToFrequency(81)).toBeCloseTo(880, 9);
    expect(midiToFrequency(57)).toBeCloseTo(220, 9);
  });

  it('converte MIDI → frequenza → MIDI senza perdite', () => {
    for (let midi = 24; midi <= 96; midi++) {
      expect(frequencyToMidi(midiToFrequency(midi))).toBeCloseTo(midi, 9);
    }
  });

  it('etichetta le note con l’ottava scientifica', () => {
    expect(midiToLabel(40)).toBe('E2');
    expect(midiToLabel(60)).toBe('C4');
    expect(midiToLabel(64)).toBe('E4');
    expect(midiToLabel(61)).toBe('C#4');
    expect(midiToLabel(61, 'flat')).toBe('Db4');
    expect(midiToNoteName(70)).toBe('A#');
    expect(octaveOf(60)).toBe(4);
    expect(octaveOf(40)).toBe(2);
  });

  it('calcola la classe di altezza anche per valori negativi', () => {
    expect(pitchClass(60)).toBe(0);
    expect(pitchClass(61)).toBe(1);
    expect(pitchClass(-1)).toBe(11);
    expect(pitchClass(61.4)).toBe(1);
  });

  it('stima la nota più vicina con lo scarto in centesimi', () => {
    const sharp = nearestPitch(441);
    expect(sharp.midi).toBe(69);
    expect(sharp.cents).toBe(4);
    const flat = nearestPitch(435);
    expect(flat.midi).toBe(69);
    expect(flat.cents).toBe(-20);
  });

  it('misura i centesimi rispetto a una nota target', () => {
    expect(centsOff(440, 69)).toBeCloseTo(0, 9);
    expect(centsOff(880, 69)).toBeCloseTo(1200, 9);
    expect(centsOff(440, 70)).toBeCloseTo(-100, 9);
  });

  it('rifiuta frequenze non valide invece di produrre NaN', () => {
    expect(() => frequencyToMidi(0)).toThrow(RangeError);
    expect(() => frequencyToMidi(-100)).toThrow(RangeError);
    expect(() => frequencyToMidi(Number.NaN)).toThrow(RangeError);
  });

  it('riconosce i nomi delle note in diesis e bemolle', () => {
    expect(noteNameToPitchClass('C#')).toBe(1);
    expect(noteNameToPitchClass('Db')).toBe(1);
    expect(noteNameToPitchClass(' E ')).toBe(4);
    expect(noteNameToPitchClass('H')).toBeNull();
  });

  it('genera intervalli cromatici validi', () => {
    expect(chromaticRange(60, 3)).toEqual([60, 61, 62]);
    expect(() => chromaticRange(60, 0)).toThrow(RangeError);
  });
});
