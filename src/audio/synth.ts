/**
 * Sintesi di corda pizzicata (Karplus–Strong) generata in memoria.
 *
 * Perché non campioni audio: nessuna dipendenza esterna, nessun download,
 * funziona offline e ogni nota può essere generata per qualsiasi MIDI.
 * Il seed è deterministico, quindi i test possono confrontare i campioni.
 */

import { midiToFrequency } from '../domain/pitch';
import type { Timbre } from '../domain/timbre';

export interface PluckOptions {
  readonly timbre: Timbre;
  /** Durata del campione in secondi. */
  readonly durationSec?: number;
  /** Seed del generatore di rumore (default derivato dal MIDI). */
  readonly seed?: number;
}

interface TimbreProfile {
  readonly durationSec: number;
  /** 0…1: contenuto armonico dell' eccitazione (plettro più o meno brillante). */
  readonly brightness: number;
  /** Amplificazione in ingresso al saturatore morbido (solo elettrica). */
  readonly drive: number;
  /**
   * Tempo in secondi per perdere metà dell'ampiezza. È indipendente dalla
   * frequenza e dalla durata del campione: due timbri si possono confrontare
   * misurando il livello allo stesso istante.
   */
  readonly halfLifeSec: number;
}

const PROFILES: Record<Timbre, TimbreProfile> = {
  acustica: { durationSec: 2.2, brightness: 0.5, drive: 1, halfLifeSec: 0.5 },
  elettrica: { durationSec: 3, brightness: 0.8, drive: 1.7, halfLifeSec: 1 },
};

/** PRNG deterministico (mulberry32): stesso seed → stesso rumore. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Genera i campioni di una nota pizzicata.
 * Il decadimento è calcolato per ottenere la stessa durata percepita a
 * qualsiasi altezza (una corda grave non deve spegnersi prima di una acuta).
 */
export function renderPluckSamples(
  sampleRate: number,
  midi: number,
  options: PluckOptions,
): Float32Array {
  if (!Number.isFinite(sampleRate) || sampleRate < 8000) {
    throw new RangeError(`Sample rate non valido: ${sampleRate}`);
  }
  const profile = PROFILES[options.timbre];
  const frequency = midiToFrequency(midi);
  if (frequency >= sampleRate / 2) {
    throw new RangeError(`Nota ${midi} oltre Nyquist a ${sampleRate} Hz`);
  }

  const durationSec = options.durationSec ?? profile.durationSec;
  const totalSamples = Math.max(64, Math.floor(sampleRate * durationSec));
  const delayLength = Math.max(2, Math.round(sampleRate / frequency));
  const output = new Float32Array(totalSamples);

  const random = mulberry32(options.seed ?? 0x9e3779b9 ^ (midi * 2654435761));
  const line = new Float32Array(delayLength);
  let previous = 0;
  for (let index = 0; index < delayLength; index++) {
    const noise = random() * 2 - 1;
    previous += profile.brightness * (noise - previous);
    line[index] = previous;
  }

  // Ogni cella della linea di ritardo viene riscritta una volta per periodo:
  // il fattore di decadimento per passaggio deriva direttamente dall'emivita.
  const decay = Math.pow(0.5, 1 / (profile.halfLifeSec * frequency));
  let cursor = 0;
  for (let index = 0; index < totalSamples; index++) {
    const current = line[cursor];
    const next = line[(cursor + 1) % delayLength];
    line[cursor] = 0.5 * (current + next) * decay;
    cursor = (cursor + 1) % delayLength;
    output[index] = profile.drive === 1 ? current : Math.tanh(current * profile.drive);
  }

  // Attacco e rilascio morbidi per evitare click.
  const attackSamples = Math.floor(sampleRate * 0.003);
  const releaseSamples = Math.floor(sampleRate * 0.05);
  for (let index = 0; index < attackSamples && index < totalSamples; index++) {
    output[index] *= index / attackSamples;
  }
  for (let index = 0; index < releaseSamples && index < totalSamples; index++) {
    const position = totalSamples - releaseSamples + index;
    output[position] *= 1 - index / releaseSamples;
  }

  let peak = 0;
  for (let index = 0; index < totalSamples; index++) {
    const value = Math.abs(output[index]);
    if (value > peak) peak = value;
  }
  if (peak > 0) {
    const scale = 0.9 / peak;
    for (let index = 0; index < totalSamples; index++) output[index] *= scale;
  }
  return output;
}
