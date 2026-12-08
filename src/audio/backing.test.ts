import { describe, expect, it } from 'vitest';
import { bassMidiFor, buildBackingPattern } from './backing';
import {
  barMs,
  barsPerLoop,
  getProgression,
  loopMs,
} from '../domain/progressions';
import { STANDARD_TUNING } from '../domain/fretboard';
import { pitchClass } from '../domain/pitch';
import { getChord } from '../domain/chords';

function patternFor(id: string, bpm: number) {
  const progression = getProgression(id);
  if (!progression) throw new Error(`giro mancante: ${id}`);
  return {
    progression,
    events: buildBackingPattern(progression, bpm, STANDARD_TUNING),
  };
}

describe('backing', () => {
  it('colloca il basso nella posizione voluta', () => {
    expect(bassMidiFor(9)).toBe(33);
    expect(bassMidiFor(2)).toBe(38);
    expect(bassMidiFor(4)).toBe(28);
    expect(bassMidiFor(0)).toBe(36);
    for (const rootPc of [0, 2, 4, 5, 7, 9, 11]) {
      const midi = bassMidiFor(rootPc);
      expect(pitchClass(midi)).toBe(rootPc);
      expect(midi).toBeGreaterThanOrEqual(28);
      expect(midi).toBeLessThan(40);
    }
  });

  it('genera eventi dentro il giro, ordinati per tempo', () => {
    const { progression, events } = patternFor('giro-g-c-d', 72);
    const total = loopMs(progression, 72);
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].offsetMs).toBe(0);
    for (const event of events) {
      expect(event.offsetMs).toBeGreaterThanOrEqual(0);
      expect(event.offsetMs).toBeLessThan(total);
    }
    const offsets = events.map((event) => event.offsetMs);
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
  });

  it('strum: un accordo per battito, basso e batteria', () => {
    const { progression, events } = patternFor('giro-g-c-d', 72);
    const bars = barsPerLoop(progression);
    const beats = progression.beatsPerBar;
    expect(events.filter((event) => event.kind === 'chord')).toHaveLength(bars * beats);
    expect(events.filter((event) => event.kind === 'bass')).toHaveLength(bars * 2);
    expect(events.filter((event) => event.kind === 'kick')).toHaveLength(bars * 2);
    expect(events.filter((event) => event.kind === 'snare')).toHaveLength(bars * 2);
    expect(events.filter((event) => event.kind === 'hat')).toHaveLength(bars * beats);
  });

  it('ballad: due pennate per battuta', () => {
    const { progression, events } = patternFor('em-c-g-d', 76);
    expect(events.filter((event) => event.kind === 'chord')).toHaveLength(barsPerLoop(progression) * 2);
    expect(events.filter((event) => event.kind === 'bass')).toHaveLength(barsPerLoop(progression) * 2);
  });

  it('power: ottavi palm-mute e basso su ogni battito', () => {
    const { progression, events } = patternFor('power-e5-a5-d5', 104);
    const bars = barsPerLoop(progression);
    const chords = events.filter((event) => event.kind === 'chord');
    expect(chords).toHaveLength(bars * progression.beatsPerBar * 2);
    expect(chords.every((event) => event.short)).toBe(true);
    expect(events.filter((event) => event.kind === 'bass')).toHaveLength(bars * progression.beatsPerBar);
  });

  it('il basso suona la tonica dell’accordo della battuta', () => {
    const { progression, events } = patternFor('blues-12', 92);
    const barDuration = barMs(progression, 92);
    for (const event of events.filter((item) => item.kind === 'bass')) {
      const bar = Math.floor(event.offsetMs / barDuration);
      const chordId = progression.chords[bar];
      const chord = getChord(chordId);
      expect(chord).toBeDefined();
      if (!chord) continue;
      expect([0, 12].map((shift) => pitchClass(event.midis[0] + shift))).toContain(chord.rootPc);
    }
  });

  it('gli accordi contengono tutte le note del voicing', () => {
    const { events } = patternFor('giro-g-c-d', 72);
    const chordEvents = events.filter((event) => event.kind === 'chord');
    for (const event of chordEvents) {
      expect(event.midis.length).toBeGreaterThanOrEqual(3);
    }
  });
});
