/**
 * Rilevamento dell'altezza con YIN (cumulative mean normalized difference).
 *
 * Scelta: YIN invece della semplice autocorrelazione perché è molto più
 * stabile sulle corde gravi, dove il periodo è lungo e i primi armonici
 * ingannano l'autocorrelazione. La funzione resta pura e testabile in Node.
 *
 * Limite dichiarato: è un rilevatore MONOFONICO. Con un accordo può leggere la
 * nota dominante o il basso, non il voicing: per questo il punteggio degli
 * accordi confronta la classe di altezza e non l'accuratezza delle singole corde.
 */

export interface PitchFrame {
  readonly frequency: number;
  /** 0…1, 1 = segnale perfettamente periodico. */
  readonly confidence: number;
  /** Livello RMS del buffer (0…1). */
  readonly rms: number;
}

export interface PitchDetectorOptions {
  readonly minFrequency?: number;
  readonly maxFrequency?: number;
  /** Soglia CMNDF: più bassa = più selettiva. */
  readonly threshold?: number;
  /** Sotto questo RMS il buffer è considerato silenzio. */
  readonly silenceRms?: number;
}

const DEFAULTS = {
  minFrequency: 70,
  maxFrequency: 1200,
  threshold: 0.15,
  silenceRms: 0.004,
} as const;

export function rms(samples: Float32Array): number {
  let sum = 0;
  for (let index = 0; index < samples.length; index++) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Stima la frequenza fondamentale del buffer.
 * Restituisce null per silenzio o segnale non periodico.
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  options: PitchDetectorOptions = {},
): PitchFrame | null {
  const config = { ...DEFAULTS, ...options };
  if (samples.length < 256 || !Number.isFinite(sampleRate) || sampleRate <= 0) return null;

  const level = rms(samples);
  if (level < config.silenceRms) return null;

  const tauMin = Math.max(2, Math.floor(sampleRate / config.maxFrequency));
  const tauMax = Math.min(Math.ceil(sampleRate / config.minFrequency), Math.floor(samples.length / 2));
  if (tauMax <= tauMin + 2) return null;

  const window = samples.length - tauMax;
  const difference = new Float64Array(tauMax + 1);
  for (let tau = tauMin; tau <= tauMax; tau++) {
    let sum = 0;
    for (let index = 0; index < window; index++) {
      const delta = samples[index] - samples[index + tau];
      sum += delta * delta;
    }
    difference[tau] = sum;
  }

  const normalized = new Float64Array(tauMax + 1);
  normalized[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    runningSum += difference[tau];
    normalized[tau] = runningSum === 0 ? 1 : (difference[tau] * tau) / runningSum;
  }

  let bestTau = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (normalized[tau] < config.threshold) {
      let candidate = tau;
      while (candidate + 1 <= tauMax && normalized[candidate + 1] < normalized[candidate]) {
        candidate += 1;
      }
      bestTau = candidate;
      break;
    }
  }

  if (bestTau < 0) {
    // Nessun minimo sotto soglia: si prova il minimo globale, ma solo se è credibile.
    let globalMin = tauMin;
    for (let tau = tauMin + 1; tau <= tauMax; tau++) {
      if (normalized[tau] < normalized[globalMin]) globalMin = tau;
    }
    if (normalized[globalMin] > 0.6) return null;
    bestTau = globalMin;
  }

  const before = bestTau > tauMin ? normalized[bestTau - 1] : normalized[bestTau];
  const center = normalized[bestTau];
  const after = bestTau + 1 <= tauMax ? normalized[bestTau + 1] : normalized[bestTau];
  const denominator = 2 * (2 * center - before - after);
  const shift = denominator !== 0 ? (after - before) / denominator : 0;
  const refinedTau = bestTau + Math.max(-0.5, Math.min(0.5, shift));
  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency <= 0) return null;

  return {
    frequency,
    confidence: Math.max(0, Math.min(1, 1 - center)),
    rms: level,
  };
}

export interface SegmenterFrame {
  readonly timeMs: number;
  /** MIDI rilevato, oppure null se il frame non è affidabile. */
  readonly midi: number | null;
  readonly clarity: number;
}

export interface SegmenterOptions {
  /** Frame consecutivi necessari per confermare una nota. */
  readonly minFrames?: number;
  /** Frame non chiari che chiudono la nota attiva. */
  readonly releaseFrames?: number;
  readonly minClarity?: number;
}

export interface NoteOnset {
  readonly midi: number;
  readonly timeMs: number;
  readonly clarity: number;
}

/**
 * Segmentatore di note: trasforma una sequenza di frame (60 fps) in eventi di
 * attacco. Serve a non contare la stessa nota decine di volte e a ignorare i
 * glissando del rilevatore.
 */
export class NoteSegmenter {
  private readonly minFrames: number;
  private readonly releaseFrames: number;
  private readonly minClarity: number;
  private candidate: number | null = null;
  private candidateFrames = 0;
  private active: number | null = null;
  private silentFrames = 0;

  constructor(options: SegmenterOptions = {}) {
    this.minFrames = Math.max(1, options.minFrames ?? 3);
    this.releaseFrames = Math.max(1, options.releaseFrames ?? 4);
    this.minClarity = options.minClarity ?? 0.72;
  }

  reset(): void {
    this.candidate = null;
    this.candidateFrames = 0;
    this.active = null;
    this.silentFrames = 0;
  }

  push(frame: SegmenterFrame): NoteOnset | null {
    const unclear = frame.midi === null || frame.clarity < this.minClarity;
    if (unclear) {
      this.candidate = null;
      this.candidateFrames = 0;
      this.silentFrames += 1;
      if (this.silentFrames >= this.releaseFrames) this.active = null;
      return null;
    }

    this.silentFrames = 0;
    if (frame.midi !== this.candidate) {
      this.candidate = frame.midi;
      this.candidateFrames = 1;
    } else {
      this.candidateFrames += 1;
    }
    if (this.candidateFrames < this.minFrames) return null;
    if (this.active === frame.midi) return null;
    this.active = frame.midi;
    return { midi: frame.midi, timeMs: frame.timeMs, clarity: frame.clarity };
  }
}
