/**
 * Stato persistito in localStorage.
 *
 * Regola di sicurezza dei dati: un file corrotto o di una versione futura non
 * deve rompere l'app. `parseState` è tollerante e ricade su uno stato iniziale.
 */

import { createMastery, reviewMastery, type MasteryRecord } from './learner';
import { LATENCY_LIMIT_MS } from './scoring';
import { isTimbre, type Timbre } from './timbre';

export const STORAGE_KEY = 'guitarwork.progress.v1';
export const STATE_VERSION = 1;

export interface SessionSummary {
  readonly exerciseId: string;
  readonly score: number;
  readonly accuracyPct: number;
  readonly timingScore: number;
  readonly bpm: number;
  readonly atMs: number;
}

export interface Settings {
  readonly tuningId: string;
  readonly timbre: Timbre;
  readonly metronomeBpm: number;
  readonly showNoteNames: boolean;
  /** Compensazione della latenza di ascolto, in ms (±400). */
  readonly latencyOffsetMs: number;
}

export interface ProgressState {
  readonly version: typeof STATE_VERSION;
  readonly xp: number;
  readonly mastery: Readonly<Record<string, MasteryRecord>>;
  readonly sessions: readonly SessionSummary[];
  readonly streakDays: number;
  readonly lastPracticeDay: string | null;
  readonly settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  tuningId: 'standard',
  timbre: 'acustica',
  metronomeBpm: 80,
  showNoteNames: true,
  latencyOffsetMs: 0,
};

/** Soglie XP per livello: indice 0 = livello 1. */
export const LEVEL_THRESHOLDS = [0, 60, 160, 320, 560, 900, 1300, 1800] as const;

export function xpForScore(score: number): number {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  return Math.ceil(clamped / 10);
}

export function levelFromXp(xp: number): number {
  let level = 1;
  LEVEL_THRESHOLDS.forEach((threshold, index) => {
    if (xp >= threshold) level = index + 1;
  });
  return level;
}

export interface LevelProgress {
  readonly level: number;
  readonly currentXp: number;
  readonly nextThreshold: number | null;
  readonly pct: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFromXp(xp);
  const next = LEVEL_THRESHOLDS[level];
  if (next === undefined) return { level, currentXp: xp, nextThreshold: null, pct: 100 };
  const base = LEVEL_THRESHOLDS[level - 1] ?? 0;
  const pct = next === base ? 100 : Math.round(((xp - base) / (next - base)) * 100);
  return { level, currentXp: xp, nextThreshold: next, pct: Math.min(100, Math.max(0, pct)) };
}

/** Chiave giorno in ora locale (YYYY-MM-DD), indipendente dal fuso del server. */
export function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function previousDayKey(key: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  date.setDate(date.getDate() - 1);
  return dayKey(date.getTime());
}

export function nextStreak(lastDay: string | null, today: string, current: number): number {
  if (lastDay === today) return Math.max(1, current);
  if (lastDay !== null && previousDayKey(today) === lastDay) return Math.max(1, current + 1);
  return 1;
}

export function createInitialState(now: number = Date.now()): ProgressState {
  return {
    version: STATE_VERSION,
    xp: 0,
    mastery: {},
    sessions: [],
    streakDays: 0,
    lastPracticeDay: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeMastery(value: unknown): MasteryRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.skillId !== 'string' || record.skillId.length === 0) return null;
  return {
    skillId: record.skillId,
    attempts: Math.max(0, Math.floor(finiteNumber(record.attempts, 0))),
    bestScore: Math.min(100, Math.max(0, finiteNumber(record.bestScore, 0))),
    lastScore: Math.min(100, Math.max(0, finiteNumber(record.lastScore, 0))),
    ease: Math.min(2.6, Math.max(1.3, finiteNumber(record.ease, 2.5))),
    intervalDays: Math.max(0, Math.floor(finiteNumber(record.intervalDays, 0))),
    dueAt: finiteNumber(record.dueAt, 0),
    lastPracticedAt: finiteNumber(record.lastPracticedAt, 0),
  };
}

function sanitizeSettings(value: unknown): Settings {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_SETTINGS };
  const raw = value as Record<string, unknown>;
  return {
    tuningId: typeof raw.tuningId === 'string' ? raw.tuningId : DEFAULT_SETTINGS.tuningId,
    timbre: isTimbre(raw.timbre) ? raw.timbre : DEFAULT_SETTINGS.timbre,
    metronomeBpm: Math.min(
      220,
      Math.max(30, Math.round(finiteNumber(raw.metronomeBpm, DEFAULT_SETTINGS.metronomeBpm))),
    ),
    showNoteNames: typeof raw.showNoteNames === 'boolean' ? raw.showNoteNames : true,
    latencyOffsetMs: Math.min(
      LATENCY_LIMIT_MS,
      Math.max(-LATENCY_LIMIT_MS, Math.round(finiteNumber(raw.latencyOffsetMs, 0))),
    ),
  };
}

function sanitizeSessions(value: unknown): SessionSummary[] {
  if (!Array.isArray(value)) return [];
  const sessions: SessionSummary[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.exerciseId !== 'string') continue;
    sessions.push({
      exerciseId: raw.exerciseId,
      score: Math.min(100, Math.max(0, finiteNumber(raw.score, 0))),
      accuracyPct: Math.min(100, Math.max(0, finiteNumber(raw.accuracyPct, 0))),
      timingScore: Math.min(100, Math.max(0, finiteNumber(raw.timingScore, 0))),
      bpm: Math.min(220, Math.max(30, Math.round(finiteNumber(raw.bpm, 60)))),
      atMs: finiteNumber(raw.atMs, Date.now()),
    });
  }
  return sessions.slice(0, 60);
}

export function parseState(raw: string | null, now: number = Date.now()): ProgressState {
  if (!raw) return createInitialState(now);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createInitialState(now);
  }
  if (typeof parsed !== 'object' || parsed === null) return createInitialState(now);
  const data = parsed as Record<string, unknown>;
  if (data.version !== STATE_VERSION) return createInitialState(now);

  const mastery: Record<string, MasteryRecord> = {};
  if (typeof data.mastery === 'object' && data.mastery !== null) {
    for (const [key, value] of Object.entries(data.mastery as Record<string, unknown>)) {
      const record = sanitizeMastery(value);
      if (record) mastery[key] = record;
    }
  }

  return {
    version: STATE_VERSION,
    xp: Math.max(0, Math.floor(finiteNumber(data.xp, 0))),
    mastery,
    sessions: sanitizeSessions(data.sessions),
    streakDays: Math.max(0, Math.floor(finiteNumber(data.streakDays, 0))),
    lastPracticeDay: typeof data.lastPracticeDay === 'string' ? data.lastPracticeDay : null,
    settings: sanitizeSettings(data.settings),
  };
}

export function serializeState(state: ProgressState): string {
  return JSON.stringify(state);
}

export interface SessionInput {
  readonly exerciseId: string;
  readonly score: number;
  readonly accuracyPct: number;
  readonly timingScore: number;
  readonly bpm: number;
}

/** Applica una sessione: XP, mastery, streak e storico. Pura. */
export function applySession(
  state: ProgressState,
  input: SessionInput,
  now: number = Date.now(),
): ProgressState {
  const score = Math.min(100, Math.max(0, Math.round(input.score)));
  const previous = state.mastery[input.exerciseId] ?? createMastery(input.exerciseId, now);
  const mastery = reviewMastery(previous, score, now);
  const today = dayKey(now);
  const session: SessionSummary = {
    exerciseId: input.exerciseId,
    score,
    accuracyPct: Math.min(100, Math.max(0, Math.round(input.accuracyPct))),
    timingScore: Math.min(100, Math.max(0, Math.round(input.timingScore))),
    bpm: Math.min(220, Math.max(30, Math.round(input.bpm))),
    atMs: now,
  };

  return {
    ...state,
    xp: state.xp + xpForScore(score),
    mastery: { ...state.mastery, [input.exerciseId]: mastery },
    sessions: [session, ...state.sessions].slice(0, 60),
    streakDays: nextStreak(state.lastPracticeDay, today, state.streakDays),
    lastPracticeDay: today,
  };
}

export function updateSettings(state: ProgressState, patch: Partial<Settings>): ProgressState {
  return { ...state, settings: sanitizeSettings({ ...state.settings, ...patch }) };
}

/** Azzera i progressi ma conserva le preferenze. */
export function resetProgress(state: ProgressState, now: number = Date.now()): ProgressState {
  return { ...createInitialState(now), settings: state.settings };
}
