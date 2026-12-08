import { describe, expect, it } from 'vitest';
import {
  EASE_MIN,
  createMastery,
  dueRecords,
  isDue,
  qualityFromScore,
  reviewMastery,
  weakestRecords,
  type MasteryRecord,
} from './learner';

const NOW = Date.UTC(2026, 0, 1, 10, 0, 0);
const DAY = 86_400_000;

describe('learner', () => {
  it('parte da un modello neutro', () => {
    const record = createMastery('scala-do', NOW);
    expect(record.attempts).toBe(0);
    expect(record.ease).toBe(2.5);
    expect(isDue(record, NOW)).toBe(true);
  });

  it('mappa il punteggio sulla qualità SM-2', () => {
    expect(qualityFromScore(100)).toBe(5);
    expect(qualityFromScore(85)).toBe(4);
    expect(qualityFromScore(70)).toBe(3);
    expect(qualityFromScore(50)).toBe(2);
    expect(qualityFromScore(10)).toBe(1);
  });

  it('programma la prima revisione dopo un giorno', () => {
    const record = reviewMastery(createMastery('a', NOW), 95, NOW);
    expect(record.attempts).toBe(1);
    expect(record.intervalDays).toBe(1);
    expect(record.dueAt).toBe(NOW + DAY);
    expect(record.bestScore).toBe(95);
    expect(isDue(record, NOW)).toBe(false);
    expect(isDue(record, NOW + DAY)).toBe(true);
  });

  it('allunga l’intervallo con le ripetizioni riuscite', () => {
    let record: MasteryRecord = createMastery('a', NOW);
    record = reviewMastery(record, 95, NOW);
    record = reviewMastery(record, 95, NOW + DAY);
    expect(record.intervalDays).toBe(3);
    record = reviewMastery(record, 95, NOW + 4 * DAY);
    expect(record.intervalDays).toBeGreaterThan(3);
  });

  it('azzera l’intervallo e abbassa l’ease dopo un fallimento', () => {
    let record = reviewMastery(createMastery('a', NOW), 95, NOW);
    const failed = reviewMastery(record, 20, NOW + DAY);
    expect(failed.intervalDays).toBe(1);
    expect(failed.ease).toBeLessThan(record.ease);
    expect(failed.bestScore).toBe(95);
    expect(failed.lastScore).toBe(20);
  });

  it('mantiene l’ease nel range dichiarato', () => {
    let record = createMastery('a', NOW);
    for (let index = 0; index < 25; index++) record = reviewMastery(record, 0, NOW);
    expect(record.ease).toBeGreaterThanOrEqual(EASE_MIN);
    expect(record.ease).toBeLessThanOrEqual(2.6);
  });

  it('ordina gli esercizi scaduti per scadenza', () => {
    const early = reviewMastery(createMastery('early', NOW), 60, NOW - 10 * DAY);
    const late = reviewMastery(createMastery('late', NOW), 60, NOW - 2 * DAY);
    const fresh = reviewMastery(createMastery('fresh', NOW), 95, NOW);
    const due = dueRecords([late, early, fresh], NOW, 5);
    expect(due.map((record) => record.skillId)).toEqual(['early', 'late']);
  });

  it('individua le abilità più fragili', () => {
    const weak = reviewMastery(createMastery('weak', NOW), 30, NOW);
    const strong = reviewMastery(createMastery('strong', NOW), 99, NOW);
    expect(weakestRecords([strong, weak], 1)[0].skillId).toBe('weak');
  });
});
