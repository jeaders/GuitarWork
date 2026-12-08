import { describe, expect, it } from 'vitest';
import {
  STATE_VERSION,
  applySession,
  createInitialState,
  dayKey,
  levelFromXp,
  levelProgress,
  nextStreak,
  parseState,
  resetProgress,
  serializeState,
  updateSettings,
  xpForScore,
  type SessionInput,
} from './storage';
import type { Timbre } from './timbre';

const DAY_ONE = new Date(2026, 0, 1, 20, 0, 0).getTime();
const DAY_TWO = new Date(2026, 0, 2, 20, 0, 0).getTime();
const DAY_FOUR = new Date(2026, 0, 4, 20, 0, 0).getTime();

const input: SessionInput = {
  exerciseId: 'scala-do',
  score: 90,
  accuracyPct: 100,
  timingScore: 80,
  bpm: 70,
};

describe('storage', () => {
  it('crea uno stato iniziale coerente', () => {
    const state = createInitialState(DAY_ONE);
    expect(state.version).toBe(STATE_VERSION);
    expect(state.xp).toBe(0);
    expect(state.mastery).toEqual({});
    expect(state.settings.tuningId).toBe('standard');
  });

  it('converte XP e livelli in modo monotono', () => {
    expect(xpForScore(0)).toBe(0);
    expect(xpForScore(91)).toBe(10);
    expect(xpForScore(100)).toBe(10);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(60)).toBe(2);
    expect(levelFromXp(160)).toBe(3);
    expect(levelProgress(110)).toEqual({ level: 2, currentXp: 110, nextThreshold: 160, pct: 50 });
    expect(levelProgress(999_999).nextThreshold).toBeNull();
    expect(levelProgress(999_999).pct).toBe(100);
  });

  it('calcola il giorno in ora locale', () => {
    expect(dayKey(new Date(2026, 0, 5, 12).getTime())).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026-12-31');
  });

  it('registra una sessione con XP, mastery e storico', () => {
    const state = applySession(createInitialState(DAY_ONE), input, DAY_ONE);
    expect(state.xp).toBe(9);
    expect(state.mastery['scala-do'].lastScore).toBe(90);
    expect(state.mastery['scala-do'].attempts).toBe(1);
    expect(state.sessions[0].exerciseId).toBe('scala-do');
    expect(state.streakDays).toBe(1);
    expect(state.lastPracticeDay).toBe('2026-01-01');
  });

  it('incrementa la streak solo nei giorni consecutivi', () => {
    let state = applySession(createInitialState(DAY_ONE), input, DAY_ONE);
    state = applySession(state, input, DAY_ONE);
    expect(state.streakDays).toBe(1);
    expect(state.xp).toBe(18);

    state = applySession(state, input, DAY_TWO);
    expect(state.streakDays).toBe(2);

    state = applySession(state, input, DAY_FOUR);
    expect(state.streakDays).toBe(1);
  });

  it('gestisce nextStreak ai bordi del mese', () => {
    expect(nextStreak('2026-01-31', '2026-02-01', 4)).toBe(5);
    expect(nextStreak('2026-02-28', '2026-03-01', 2)).toBe(3);
    expect(nextStreak(null, '2026-03-01', 9)).toBe(1);
    expect(nextStreak('2026-03-01', '2026-03-02', 0)).toBe(1);
  });

  it('limita lo storico a 60 sessioni', () => {
    let state = createInitialState(DAY_ONE);
    for (let index = 0; index < 70; index++) state = applySession(state, input, DAY_ONE);
    expect(state.sessions).toHaveLength(60);
  });

  it('è tollerante con dati corrotti o di altre versioni', () => {
    expect(parseState(null).xp).toBe(0);
    expect(parseState('non-json').xp).toBe(0);
    expect(parseState('null').xp).toBe(0);
    expect(parseState(JSON.stringify({ version: 99, xp: 500 })).xp).toBe(0);
    expect(parseState(JSON.stringify({ version: 1, xp: 'molto' })).xp).toBe(0);
  });

  it('sanifica i campi fuori range', () => {
    const raw = JSON.stringify({
      version: 1,
      xp: -5,
      streakDays: 3,
      mastery: {
        a: { skillId: 'a', attempts: -2, bestScore: 500, ease: 99, intervalDays: -3, dueAt: 0 },
        b: { skillId: 42 },
      },
      settings: { tuningId: 7, timbre: 'basso', metronomeBpm: 999, showNoteNames: 'sì' },
    });
    const state = parseState(raw);
    expect(state.xp).toBe(0);
    expect(state.mastery.a.ease).toBe(2.6);
    expect(state.mastery.a.bestScore).toBe(100);
    expect(state.mastery.b).toBeUndefined();
    expect(state.settings.timbre).toBe('acustica');
    expect(state.settings.metronomeBpm).toBe(220);
    expect(state.settings.tuningId).toBe('standard');
    expect(state.settings.showNoteNames).toBe(true);
  });

  it('sopravvive a un ciclo di serializzazione', () => {
    const state = applySession(createInitialState(DAY_ONE), input, DAY_ONE);
    const restored = parseState(serializeState(state));
    expect(restored.xp).toBe(state.xp);
    expect(restored.mastery['scala-do']).toEqual(state.mastery['scala-do']);
    expect(restored.sessions[0]).toEqual(state.sessions[0]);
  });

  it('aggiorna le preferenze validandole', () => {
    const state = createInitialState(DAY_ONE);
    expect(updateSettings(state, { timbre: 'elettrica' }).settings.timbre).toBe('elettrica');
    expect(
      updateSettings(state, { timbre: 'basso' as unknown as Timbre }).settings.timbre,
    ).toBe('acustica');
  });

  it('azzera i progressi conservando le preferenze', () => {
    const state = applySession(updateSettings(createInitialState(DAY_ONE), { tuningId: 'drop-d' }), input, DAY_ONE);
    const reset = resetProgress(state, DAY_TWO);
    expect(reset.xp).toBe(0);
    expect(reset.mastery).toEqual({});
    expect(reset.settings.tuningId).toBe('drop-d');
  });
});
