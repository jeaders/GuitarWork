/**
 * Modello del discente: ripetizione dilazionata (versione semplificata di SM-2).
 * L'obiettivo non è "studiare di più" ma rivedere ogni esercizio al momento
 * in cui sta per essere dimenticato.
 */

export interface MasteryRecord {
  readonly skillId: string;
  readonly attempts: number;
  readonly bestScore: number;
  readonly lastScore: number;
  /** Fattore di facilità 1.3–2.6. */
  readonly ease: number;
  readonly intervalDays: number;
  readonly dueAt: number;
  readonly lastPracticedAt: number;
}

export const EASE_MIN = 1.3;
export const EASE_MAX = 2.6;
const DAY_MS = 86_400_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createMastery(skillId: string, now: number): MasteryRecord {
  return {
    skillId,
    attempts: 0,
    bestScore: 0,
    lastScore: 0,
    ease: 2.5,
    intervalDays: 0,
    dueAt: now,
    lastPracticedAt: 0,
  };
}

/** Qualità SM-2 (0–5) derivata dal punteggio 0–100. */
export function qualityFromScore(score: number): number {
  if (score >= 93) return 5;
  if (score >= 80) return 4;
  if (score >= 60) return 3;
  if (score >= 40) return 2;
  return 1;
}

export function reviewMastery(previous: MasteryRecord, score: number, now: number): MasteryRecord {
  const clamped = clamp(Math.round(score), 0, 100);
  const quality = qualityFromScore(clamped);
  const attempts = previous.attempts + 1;
  const ease = clamp(
    previous.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
    EASE_MIN,
    EASE_MAX,
  );

  let intervalDays: number;
  if (quality < 3) {
    intervalDays = 1;
  } else if (attempts <= 1) {
    intervalDays = 1;
  } else if (attempts === 2) {
    intervalDays = 3;
  } else {
    intervalDays = Math.max(1, Math.round(previous.intervalDays * ease));
  }

  return {
    skillId: previous.skillId,
    attempts,
    bestScore: Math.max(previous.bestScore, clamped),
    lastScore: clamped,
    ease: Math.round(ease * 100) / 100,
    intervalDays,
    dueAt: now + intervalDays * DAY_MS,
    lastPracticedAt: now,
  };
}

export function isDue(record: MasteryRecord, now: number): boolean {
  return record.dueAt <= now;
}

/** Esercizi da rivedere prima (scaduti) e poi per scadenza più vicina. */
export function dueRecords(
  records: readonly MasteryRecord[],
  now: number,
  limit = 3,
): MasteryRecord[] {
  return records
    .filter((record) => isDue(record, now))
    .sort((a, b) => a.dueAt - b.dueAt || a.bestScore - b.bestScore)
    .slice(0, limit);
}

/** Ordinamento per "quanto è fragile" l'abilità: punteggio basso e scadenza vicina. */
export function weakestRecords(records: readonly MasteryRecord[], limit = 3): MasteryRecord[] {
  return [...records]
    .sort((a, b) => a.bestScore - b.bestScore || b.dueAt - a.dueAt)
    .slice(0, limit);
}
