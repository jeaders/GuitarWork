import { describe, expect, it } from 'vitest';
import {
  CHORD_SHAPES,
  filterShapes,
  getChord,
  powerChord,
  shapePitchClasses,
  shapeSpan,
  shapeToMidis,
  validateShape,
  type ChordShape,
} from './chords';
import { STANDARD_TUNING } from './fretboard';

describe('chords', () => {
  it('tutti i voicing della libreria sono strutturalmente validi', () => {
    for (const chord of CHORD_SHAPES) {
      expect(validateShape(chord), chord.id).toEqual([]);
    }
  });

  it('non contiene id duplicati', () => {
    const ids = CHORD_SHAPES.map((chord) => chord.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Em produce le note attese', () => {
    const em = getChord('em');
    expect(em).toBeDefined();
    expect(shapeToMidis(em as ChordShape)).toEqual([40, 47, 52, 55, 59, 64]);
  });

  it('Do maggiore contiene solo Do, Mi, Sol', () => {
    const c = getChord('c') as ChordShape;
    expect([...shapePitchClasses(c)].sort((a, b) => a - b)).toEqual([0, 4, 7]);
  });

  it('calcola l’estensione della diteggiatura', () => {
    expect(shapeSpan(getChord('em') as ChordShape)).toBe(0);
    expect(shapeSpan(getChord('c') as ChordShape)).toBe(2);
    expect(shapeSpan(getChord('g') as ChordShape)).toBe(1);
  });

  it('segnala diteggiature impossibili', () => {
    const bad: ChordShape = {
      id: 'bad',
      name: 'X',
      rootPc: 0,
      quality: 'maggiore',
      frets: [1, 6, -1, -1, -1, -1],
      tags: ['acustica'],
      difficulty: 1,
      tip: '',
    };
    expect(validateShape(bad)).toContain('"bad": estensione 5 tasti, oltre il limite di 4');

    const muted: ChordShape = { ...bad, frets: [-1, -1, -1, -1, -1, -1] };
    expect(validateShape(muted).join(' ')).toContain('almeno 2 corde');

    const short = { ...bad, frets: [1, 2] } as unknown as ChordShape;
    expect(validateShape(short)[0]).toContain('attese 6 corde');
  });

  it('costruisce power chord mobili coerenti', () => {
    const g5 = powerChord(0, 3);
    expect(g5.name).toBe('G5');
    expect(g5.frets).toEqual([3, 5, 5, -1, -1, -1]);
    expect([...shapePitchClasses(g5)].sort((a, b) => a - b)).toEqual([2, 7]);

    const c5 = powerChord(1, 3);
    expect(c5.name).toBe('C5');
    expect(c5.frets).toEqual([-1, 3, 5, 5, -1, -1]);
    expect(() => powerChord(0, 18)).toThrow(RangeError);
    expect(validateShape(g5)).toEqual([]);
    expect(validateShape(c5)).toEqual([]);
  });

  it('filtra per strumento, difficoltà e nome', () => {
    const electric = filterShapes({ instrument: 'elettrica' });
    expect(electric.length).toBeGreaterThan(0);
    expect(filterShapes({ instrument: 'acustica' }).some((c) => c.id === 'e5')).toBe(false);
    expect(filterShapes({ difficulty: 1 }).every((c) => c.difficulty === 1)).toBe(true);
    expect(filterShapes({ search: 'em' }).map((c) => c.id)).toEqual(['em', 'em7']);
  });

  it('restituisce undefined per accordi sconosciuti', () => {
    expect(getChord('zzz')).toBeUndefined();
  });

  it('rispetta l’accordatura passata', () => {
    const em = getChord('em') as ChordShape;
    expect(shapeToMidis(em, { ...STANDARD_TUNING, strings: [38, 45, 50, 55, 59, 64] })[0]).toBe(38);
  });
});
