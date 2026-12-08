import { describe, expect, it } from 'vitest';
import {
  GUITAR_KEYS,
  shouldStrumOnSpace,
  stringIndexForCode,
  stringIndexForLabel,
  type SpaceContext,
} from './guitarKeyboard';

describe('mappatura A–H', () => {
  it('mappa A–H sulle sei corde dalla 6ª alla 1ª', () => {
    expect(GUITAR_KEYS.map((binding) => binding.label)).toEqual(['A', 'S', 'D', 'F', 'G', 'H']);
    expect(GUITAR_KEYS.map((binding) => binding.code)).toEqual([
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyF',
      'KeyG',
      'KeyH',
    ]);
    expect(GUITAR_KEYS.map((binding) => binding.stringIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('risolve i codici fisici indipendentemente dal layout', () => {
    expect(stringIndexForCode('KeyA')).toBe(0);
    expect(stringIndexForCode('KeyD')).toBe(2);
    expect(stringIndexForCode('KeyH')).toBe(5);
  });

  it('accetta anche la lettera prodotta, per i layout non QWERTY', () => {
    expect(stringIndexForLabel('a')).toBe(0);
    expect(stringIndexForLabel('H')).toBe(5);
    expect(stringIndexForLabel('z')).toBeNull();
  });

  it('non intercetta tasti non mappati', () => {
    expect(stringIndexForCode('KeyZ')).toBeNull();
    expect(stringIndexForCode('Space')).toBeNull();
    expect(stringIndexForCode('Digit1')).toBeNull();
  });
});

describe('Spazio', () => {
  const base: SpaceContext = { focusedOnStage: false, hovered: false, focusedIsControl: false };

  it('pennata con chitarra a fuoco o sotto il puntatore', () => {
    expect(shouldStrumOnSpace({ ...base, focusedOnStage: true })).toBe(true);
    expect(shouldStrumOnSpace({ ...base, hovered: true })).toBe(true);
  });

  it('lascia scorrere e attivare i controlli quando la chitarra non è coinvolta', () => {
    expect(shouldStrumOnSpace(base)).toBe(false);
    expect(
      shouldStrumOnSpace({ focusedOnStage: true, hovered: true, focusedIsControl: true }),
    ).toBe(false);
  });
});
