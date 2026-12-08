import { describe, expect, it } from 'vitest';
import { clickInfo } from './metronome';

describe('clickInfo', () => {
  it('accenta il primo battito e marca gli altri', () => {
    expect(clickInfo(0, 4, 1)).toEqual({ beat: 0, accent: true, isBeatStart: true, gain: 0.3 });
    expect(clickInfo(1, 4, 1)).toEqual({ beat: 1, accent: false, isBeatStart: true, gain: 0.14 });
    expect(clickInfo(3, 4, 1).beat).toBe(3);
    expect(clickInfo(4, 4, 1).beat).toBe(0);
    expect(clickInfo(4, 4, 1).accent).toBe(true);
  });

  it('distingue le suddivisioni dagli accenti di battito', () => {
    const sub = clickInfo(1, 4, 2);
    expect(sub.beat).toBe(0);
    expect(sub.isBeatStart).toBe(false);
    expect(sub.accent).toBe(false);
    expect(sub.gain).toBe(0.065);
    expect(clickInfo(2, 4, 2).beat).toBe(1);
    expect(clickInfo(2, 4, 2).isBeatStart).toBe(true);

    const sixteenth = clickInfo(1, 4, 4);
    expect(sixteenth.beat).toBe(0);
    expect(sixteenth.isBeatStart).toBe(false);
  });

  it('mantiene il battito corretto anche con molte suddivisioni', () => {
    for (let tick = 0; tick < 16; tick++) {
      expect(clickInfo(tick, 4, 4).beat).toBe(Math.floor(tick / 4) % 4);
    }
    expect(clickInfo(16, 4, 4)).toMatchObject({ beat: 0, accent: true });
  });

  it('gestisce battute non in quattro e valori limite', () => {
    expect(clickInfo(6, 3, 2)).toMatchObject({ beat: 0, accent: true });
    expect(clickInfo(0, 4, 0).isBeatStart).toBe(true);
    expect(clickInfo(0, 4, 99).isBeatStart).toBe(true);
  });
});
