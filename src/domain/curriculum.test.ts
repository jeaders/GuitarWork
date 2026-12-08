import { describe, expect, it } from 'vitest';
import { STANDARD_TUNING } from './fretboard';
import { getChord } from './chords';
import {
  buildCurriculum,
  buildModules,
  buildTimeline,
  findExercise,
  MAX_BPM,
  MIN_BPM,
  type Exercise,
} from './curriculum';

const exercises = buildCurriculum(STANDARD_TUNING);

describe('curriculum', () => {
  it('genera esercizi con id unici e dati completi', () => {
    const ids = exercises.map((exercise) => exercise.id);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids).size).toBe(ids.length);
    for (const exercise of exercises) {
      expect(exercise.title.length).toBeGreaterThan(0);
      expect(exercise.description.length).toBeGreaterThan(20);
      expect(exercise.steps.length).toBeGreaterThan(3);
      expect(exercise.bpm).toBeGreaterThanOrEqual(MIN_BPM);
      expect(exercise.bpm).toBeLessThanOrEqual(MAX_BPM);
    }
  });

  it('ogni step ha posizioni suonabili sulla tastiera', () => {
    for (const exercise of exercises) {
      for (const step of exercise.steps) {
        expect(step.midis.length, `${exercise.id}: ${step.label}`).toBeGreaterThan(0);
        expect(step.positions.length, `${exercise.id}: ${step.label}`).toBeGreaterThan(0);
        for (const position of step.positions) {
          expect(position.string).toBeGreaterThanOrEqual(0);
          expect(position.string).toBeLessThanOrEqual(5);
          expect(position.fret).toBeGreaterThanOrEqual(0);
          expect(position.fret).toBeLessThanOrEqual(15);
        }
        for (const position of step.positions) {
          const midi = STANDARD_TUNING.strings[position.string] + position.fret;
          expect(step.midis, `${exercise.id}: ${step.label}`).toContain(midi);
        }
      }
    }
  });

  it('gli step di accordo puntano a voicing esistenti', () => {
    const chordSteps = exercises.flatMap((exercise) =>
      exercise.steps.filter((step) => step.kind === 'chord'),
    );
    expect(chordSteps.length).toBeGreaterThan(4);
    for (const step of chordSteps) {
      expect(step.chordId).toBeDefined();
      expect(getChord(step.chordId as string)).toBeDefined();
    }
  });

  it('il ragnatela cromatica copre 4 tasti per 6 corde', () => {
    const spider = findExercise(exercises, 'cromatica') as Exercise;
    expect(spider.steps).toHaveLength(24);
    expect(spider.steps[0].positions[0]).toEqual({ string: 0, fret: 1 });
    expect(spider.steps[23].positions[0]).toEqual({ string: 5, fret: 4 });
  });

  it('colloca gli step sulla griglia del metronomo', () => {
    const exercise = findExercise(exercises, 'scala-do') as Exercise;
    const timeline = buildTimeline(exercise, 60);
    expect(timeline.beatMs).toBe(1000);
    expect(timeline.stepMs).toBe(1000);
    expect(timeline.totalMs).toBe(exercise.steps.length * 1000);
    expect(timeline.steps[0].startMs).toBe(0);
    expect(timeline.steps[3].startMs).toBe(3000);
    expect(timeline.steps[3].durationMs).toBe(1000);
  });

  it('rispetta i battiti per step', () => {
    const exercise = findExercise(exercises, 'giro-g-c-d') as Exercise;
    const timeline = buildTimeline(exercise, 120);
    expect(timeline.beatMs).toBe(500);
    expect(timeline.stepMs).toBe(2000);
    expect(timeline.steps[1].startMs).toBe(2000);
  });

  it('rifiuta BPM fuori range', () => {
    expect(() => buildTimeline(exercises[0], MIN_BPM - 1)).toThrow(RangeError);
    expect(() => buildTimeline(exercises[0], MAX_BPM + 1)).toThrow(RangeError);
  });

  it('i moduli coprono tutti gli esercizi', () => {
    const covered = new Set(buildModules().flatMap((module) => module.exerciseIds));
    for (const exercise of exercises) {
      expect(covered.has(exercise.id), exercise.id).toBe(true);
    }
  });

  it('restituisce undefined per id sconosciuti', () => {
    expect(findExercise(exercises, 'nope')).toBeUndefined();
  });
});
