import { describe, expect, it } from 'vitest';
import {
  PROGRESSIONS,
  barMs,
  barsPerLoop,
  chordIdAtBar,
  getProgression,
  loopMs,
  validateProgression,
} from './progressions';
import { getChord } from './chords';

describe('progressions', () => {
  it('tutti i giri sono validi e citano accordi esistenti', () => {
    expect(PROGRESSIONS.length).toBeGreaterThanOrEqual(6);
    for (const progression of PROGRESSIONS) {
      expect(validateProgression(progression), progression.id).toEqual([]);
      for (const chordId of progression.chords) {
        expect(getChord(chordId), `${progression.id}: ${chordId}`).toBeDefined();
      }
    }
  });

  it('non ha id duplicati', () => {
    const ids = PROGRESSIONS.map((progression) => progression.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('include un blues di 12 battute e una jam con scala', () => {
    const blues = getProgression('blues-12');
    expect(blues?.chords).toHaveLength(12);
    expect(blues?.chords[0]).toBe('a7');
    expect(blues?.chords[8]).toBe('e7');
    const jam = getProgression('jam-la');
    expect(jam?.scale?.id).toBe('pentatonica-minore');
    expect(jam?.scale?.rootPc).toBe(9);
  });

  it('calcola durata della battuta e del giro', () => {
    const progression = getProgression('giro-g-c-d');
    expect(progression).toBeDefined();
    if (!progression) return;
    expect(barMs(progression, 60)).toBe(4000);
    expect(barsPerLoop(progression)).toBe(4);
    expect(loopMs(progression, 60)).toBe(16000);
    expect(barMs(progression, 120)).toBe(2000);
  });

  it('cicla gli accordi a ogni giro', () => {
    const blues = getProgression('blues-12');
    if (!blues) throw new Error('blues mancante');
    expect(chordIdAtBar(blues, 0)).toBe('a7');
    expect(chordIdAtBar(blues, 4)).toBe('d7');
    expect(chordIdAtBar(blues, 12)).toBe('a7');
    expect(chordIdAtBar(blues, 13)).toBe('a7');

    const pop = getProgression('giro-g-c-d');
    if (!pop) throw new Error('giro mancante');
    expect(chordIdAtBar(pop, 4)).toBe('g');
    expect(chordIdAtBar(pop, 5)).toBe('c');
  });

  it('ripete un accordo per più battute quando richiesto', () => {
    const base = getProgression('giro-g-c-d');
    if (!base) throw new Error('giro mancante');
    const slow = { ...base, barsPerChord: 2 };
    expect(chordIdAtBar(slow, 0)).toBe('g');
    expect(chordIdAtBar(slow, 1)).toBe('g');
    expect(chordIdAtBar(slow, 2)).toBe('c');
    expect(barsPerLoop(slow)).toBe(8);
  });

  it('rifiuta BPM e battute impossibili', () => {
    const progression = getProgression('giro-g-c-d');
    if (!progression) throw new Error('giro mancante');
    expect(() => barMs(progression, 10)).toThrow(RangeError);
    expect(() => barMs(progression, 300)).toThrow(RangeError);
    expect(() => chordIdAtBar(progression, -1)).toThrow(RangeError);
    expect(validateProgression({ ...progression, chords: ['zzz'] })[0]).toContain('sconosciuto');
    expect(validateProgression({ ...progression, chords: [] })[0]).toContain('nessun accordo');
  });

  it('restituisce undefined per id sconosciuti', () => {
    expect(getProgression('nope')).toBeUndefined();
  });
});
