import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  createInitialState,
  parseState,
  updateSettings,
} from './storage';

describe('impostazioni di latenza', () => {
  it('parte da zero', () => {
    expect(DEFAULT_SETTINGS.latencyOffsetMs).toBe(0);
    expect(createInitialState(0).settings.latencyOffsetMs).toBe(0);
  });

  it('conserva il valore scelto', () => {
    const state = updateSettings(createInitialState(0), { latencyOffsetMs: 120 });
    expect(state.settings.latencyOffsetMs).toBe(120);
  });

  it('limita i valori fuori scala a ±400', () => {
    const tooHigh = parseState(
      JSON.stringify({ version: 1, settings: { latencyOffsetMs: 5000 } }),
    );
    expect(tooHigh.settings.latencyOffsetMs).toBe(400);
    const tooLow = parseState(
      JSON.stringify({ version: 1, settings: { latencyOffsetMs: -5000 } }),
    );
    expect(tooLow.settings.latencyOffsetMs).toBe(-400);
  });

  it('sostituisce i valori non numerici con zero', () => {
    const state = parseState(
      JSON.stringify({ version: 1, settings: { latencyOffsetMs: 'tanto' } }),
    );
    expect(state.settings.latencyOffsetMs).toBe(0);
  });

  it('arrotonda i valori decimali', () => {
    const state = updateSettings(createInitialState(0), { latencyOffsetMs: 47.6 });
    expect(state.settings.latencyOffsetMs).toBe(48);
  });
});
