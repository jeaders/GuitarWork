import { describe, expect, it } from 'vitest';
import {
  describeMisses,
  describeWrongPitches,
  expectedNotesFrom,
  gradeLabel,
  recommendedBpm,
  scorePerformance,
  scorePerformance as score,
  timingScoreFrom,
  type Detection,
  type TimedNote,
} from './scoring';
import { STANDARD_TUNING } from './fretboard';
import { buildCurriculum, buildTimeline, findExercise } from './curriculum';

const singleNotes: TimedNote[] = [
  { label: 'E2', midis: [40], startMs: 0, durationMs: 1000, octaveSensitive: true },
  { label: 'F2', midis: [41], startMs: 1000, durationMs: 1000, octaveSensitive: true },
  { label: 'G2', midis: [43], startMs: 2000, durationMs: 1000, octaveSensitive: true },
];

function detections(...entries: Array<[midi: number, timeMs: number]>): Detection[] {
  return entries.map(([midi, timeMs]) => ({ midi, timeMs, confidence: 0.9 }));
}

describe('scoring', () => {
  it('una esecuzione perfetta vale 100', () => {
    const result = scorePerformance(singleNotes, detections([40, 10], [41, 1010], [43, 2010]), {
      timingWindowMs: 200,
    });
    expect(result.hits).toBe(3);
    expect(result.accuracyPct).toBe(100);
    expect(result.timingScore).toBe(100);
    expect(result.totalScore).toBe(100);
    expect(result.stars).toBe(3);
    expect(result.grade).toBe('Ottimo');
    expect(result.extraDetections).toBe(0);
  });

  it('penalizza le note mancanti', () => {
    const result = scorePerformance(singleNotes, detections([40, 10], [41, 1010]), {
      timingWindowMs: 200,
    });
    expect(result.hits).toBe(2);
    expect(result.misses).toBe(1);
    expect(result.accuracyPct).toBe(67);
    expect(describeMisses(result)).toEqual(['G2']);
  });

  it('distingue l’altezza sbagliata dalla nota mancante', () => {
    const result = scorePerformance(singleNotes, detections([40, 0], [42, 1000], [43, 2000]), {
      timingWindowMs: 150,
    });
    expect(result.wrongPitches).toBe(1);
    expect(result.misses).toBe(0);
    expect(result.noteResults[1].status).toBe('wrong-pitch');
    expect(result.noteResults[1].detectedMidi).toBe(42);
    expect(describeWrongPitches(result)).toEqual(['F2 → F#2']);
  });

  it('scarta le rilevazioni fuori finestra temporale', () => {
    const result = scorePerformance(singleNotes, detections([40, 10], [41, 1400], [43, 2000]), {
      timingWindowMs: 200,
    });
    expect(result.noteResults[1].status).toBe('miss');
    expect(result.hits).toBe(2);
  });

  it('non riusa la stessa rilevazione per due note', () => {
    const expected: TimedNote[] = [
      { label: 'E2', midis: [40], startMs: 0, durationMs: 500, octaveSensitive: true },
      { label: 'E2', midis: [40], startMs: 100, durationMs: 500, octaveSensitive: true },
    ];
    const result = scorePerformance(expected, detections([40, 50]), { timingWindowMs: 200 });
    expect(result.hits).toBe(1);
    expect(result.extraDetections).toBe(0);
  });

  it('per le note singole l’ottava conta', () => {
    const result = scorePerformance(
      [singleNotes[0]],
      detections([52, 10]),
      { timingWindowMs: 200, pitchToleranceSemitones: 0 },
    );
    expect(result.hits).toBe(0);
    expect(result.wrongPitches).toBe(1);
  });

  it('per gli accordi basta una classe di altezza dell’accordo', () => {
    const chord: TimedNote = {
      label: 'Em',
      midis: [40, 47, 52, 55, 59, 64],
      startMs: 0,
      durationMs: 1000,
      octaveSensitive: false,
    };
    const result = scorePerformance([chord], detections([71, 20]), { timingWindowMs: 200 });
    expect(result.hits).toBe(1);
  });

  it('misura il timing in modo graduale', () => {
    expect(timingScoreFrom(0)).toBe(100);
    expect(timingScoreFrom(60)).toBe(100);
    expect(timingScoreFrom(230)).toBe(50);
    expect(timingScoreFrom(400)).toBe(0);
    expect(timingScoreFrom(900)).toBe(0);
    expect(timingScoreFrom(null)).toBe(0);
  });

  it('somma le componenti con i pesi dichiarati', () => {
    const result = score(singleNotes, detections([40, 230], [41, 1230], [43, 2230]), {
      timingWindowMs: 300,
    });
    expect(result.accuracyPct).toBe(100);
    expect(result.timingScore).toBe(50);
    expect(result.totalScore).toBe(85);
    expect(result.stars).toBe(2);
  });

  it('gestisce un esercizio senza note attese', () => {
    const result = scorePerformance([], detections([40, 10]));
    expect(result.totalScore).toBe(0);
    expect(result.stars).toBe(0);
    expect(result.extraDetections).toBe(1);
  });

  it('suggerisce il BPM della prossima seduta', () => {
    expect(recommendedBpm(50, 80)).toBe(68);
    expect(recommendedBpm(75, 80)).toBe(80);
    expect(recommendedBpm(95, 200)).toBe(208);
    expect(recommendedBpm(0, 40)).toBe(40);
  });

  it('etichetta i punteggi', () => {
    expect(gradeLabel(97)).toBe('Ottimo');
    expect(gradeLabel(85)).toBe('Buono');
    expect(gradeLabel(65)).toBe('Sufficiente');
    expect(gradeLabel(20)).toBe('Da rivedere');
  });

  it('deriva le note attese dalla timeline del curricolo', () => {
    const exercise = findExercise(buildCurriculum(STANDARD_TUNING), 'giro-g-c-d');
    expect(exercise).toBeDefined();
    const timeline = buildTimeline(exercise as NonNullable<typeof exercise>, 60);
    const notes = expectedNotesFrom(timeline);
    expect(notes).toHaveLength(timeline.steps.length);
    expect(notes[0].octaveSensitive).toBe(false);
    expect(notes[0].midis.length).toBeGreaterThan(2);
    expect(notes[0].startMs).toBe(0);
  });
});
