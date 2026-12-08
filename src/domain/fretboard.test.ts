import { describe, expect, it } from 'vitest';
import {
  DROP_D_TUNING,
  STANDARD_TUNING,
  allPositionsOf,
  findFingering,
  fretToMidi,
  getTuning,
  guitarStringNumber,
  midiToFretOnString,
  openStringLabel,
} from './fretboard';

describe('fretboard', () => {
  it('calcola il MIDI di una posizione', () => {
    expect(fretToMidi(STANDARD_TUNING, 0, 0)).toBe(40);
    expect(fretToMidi(STANDARD_TUNING, 1, 3)).toBe(48);
    expect(fretToMidi(STANDARD_TUNING, 5, 12)).toBe(76);
  });

  it('rifiuta corde e tasti fuori range', () => {
    expect(() => fretToMidi(STANDARD_TUNING, 6, 0)).toThrow(RangeError);
    expect(() => fretToMidi(STANDARD_TUNING, -1, 0)).toThrow(RangeError);
    expect(() => fretToMidi(STANDARD_TUNING, 0, -1)).toThrow(RangeError);
    expect(() => fretToMidi(STANDARD_TUNING, 0, 25)).toThrow(RangeError);
  });

  it('trova la posizione più comoda per una nota', () => {
    expect(findFingering(STANDARD_TUNING, 48)).toEqual({ string: 1, fret: 3 });
    expect(findFingering(STANDARD_TUNING, 41)).toEqual({ string: 0, fret: 1 });
    expect(findFingering(STANDARD_TUNING, 64)).toEqual({ string: 5, fret: 0 });
  });

  it('restituisce null se la nota non è suonabile', () => {
    expect(findFingering(STANDARD_TUNING, 30)).toBeNull();
    expect(findFingering(STANDARD_TUNING, 41, 2, 12)).toBeNull();
  });

  it('elenca tutte le posizioni di un MIDI', () => {
    expect(allPositionsOf(STANDARD_TUNING, 64)).toEqual([
      { string: 2, fret: 14 },
      { string: 3, fret: 9 },
      { string: 4, fret: 5 },
      { string: 5, fret: 0 },
    ]);
  });

  it('converte MIDI → tasto con limiti espliciti', () => {
    expect(midiToFretOnString(STANDARD_TUNING, 0, 40)).toBe(0);
    expect(midiToFretOnString(STANDARD_TUNING, 0, 39)).toBeNull();
    expect(midiToFretOnString(STANDARD_TUNING, 5, 64, 10)).toBe(0);
    expect(midiToFretOnString(STANDARD_TUNING, 5, 77, 10)).toBeNull();
  });

  it('espone etichette e numerazione delle corde', () => {
    expect(openStringLabel(STANDARD_TUNING, 1)).toBe('A2');
    expect(guitarStringNumber(0)).toBe(6);
    expect(guitarStringNumber(5)).toBe(1);
  });

  it('gestisce le accordature alternative e gli id sconosciuti', () => {
    expect(DROP_D_TUNING.strings[0]).toBe(38);
    expect(getTuning('drop-d').strings[0]).toBe(38);
    expect(getTuning('inesistente').id).toBe('standard');
  });
});
