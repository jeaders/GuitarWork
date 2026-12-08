/**
 * Metronomo con scheduling anticipato ("look-ahead"): il timer JavaScript
 * accoda i click sull'orologio dell'AudioContext, che è molto più preciso di
 * setTimeout. È la tecnica raccomandata per il timing audio nel browser.
 *
 * La suddivisione (1 = quarti, 2 = ottavi, 4 = sedicesimi) è calcolata da una
 * funzione pura, così il comportamento è verificabile senza audio.
 */

import { MAX_BPM, MIN_BPM } from '../domain/curriculum';
import type { AudioEngine } from './engine';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;

export type Subdivision = 1 | 2 | 4;

export interface ClickInfo {
  readonly beat: number;
  readonly accent: boolean;
  readonly isBeatStart: boolean;
  readonly gain: number;
}

/** Posizione, accento e volume del click numero `tickIndex`. */
export function clickInfo(
  tickIndex: number,
  beatsPerBar: number,
  subdivision: number,
): ClickInfo {
  const sub = Math.max(1, Math.min(4, Math.round(subdivision)));
  const beats = Math.max(1, Math.round(beatsPerBar));
  const beat = Math.floor(tickIndex / sub) % beats;
  const isBeatStart = tickIndex % sub === 0;
  const accent = isBeatStart && beat === 0;
  const gain = accent ? 0.3 : isBeatStart ? 0.14 : 0.065;
  return { beat, accent, isBeatStart, gain };
}

export interface MetronomeOptions {
  readonly bpm: number;
  readonly beatsPerBar: number;
  readonly subdivision?: Subdivision;
  readonly onBeat?: (beat: number) => void;
}

export class Metronome {
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTickAt = 0;
  private tick = 0;
  private pendingCallbacks = new Set<ReturnType<typeof setTimeout>>();
  private bpmValue = 80;
  private beatsPerBarValue = 4;
  private subdivisionValue: Subdivision = 1;
  private onBeat: ((beat: number) => void) | undefined;

  constructor(private readonly engine: AudioEngine) {}

  get bpm(): number {
    return this.bpmValue;
  }

  get beatsPerBar(): number {
    return this.beatsPerBarValue;
  }

  get subdivision(): Subdivision {
    return this.subdivisionValue;
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  async start(options: MetronomeOptions): Promise<void> {
    this.setBpm(options.bpm);
    this.beatsPerBarValue = Math.max(1, Math.min(12, Math.round(options.beatsPerBar)));
    this.setSubdivision(options.subdivision ?? 1);
    this.onBeat = options.onBeat;
    if (this.timer !== null) return;
    const context = await this.engine.ensureContext();
    this.nextTickAt = context.currentTime + 0.06;
    this.tick = 0;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), LOOKAHEAD_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const pending of this.pendingCallbacks) clearTimeout(pending);
    this.pendingCallbacks.clear();
  }

  setBpm(bpm: number): void {
    if (!Number.isFinite(bpm)) return;
    this.bpmValue = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
  }

  setBeatsPerBar(beats: number): void {
    this.beatsPerBarValue = Math.max(1, Math.min(12, Math.round(beats)));
  }

  setSubdivision(value: number): void {
    this.subdivisionValue = value === 4 ? 4 : value === 2 ? 2 : 1;
  }

  private schedule(): void {
    const context = this.engine.contextForScheduling();
    if (!context) return;
    const secondsPerTick = 60 / (this.bpmValue * this.subdivisionValue);

    while (this.nextTickAt < context.currentTime + SCHEDULE_AHEAD_SEC) {
      const info = clickInfo(this.tick, this.beatsPerBarValue, this.subdivisionValue);
      this.engine.click(info.accent, this.nextTickAt, info.gain);

      if (this.onBeat && info.isBeatStart) {
        const delayMs = Math.max(0, (this.nextTickAt - context.currentTime) * 1000);
        const callback = this.onBeat;
        const currentBeat = info.beat;
        const timeout = setTimeout(() => {
          this.pendingCallbacks.delete(timeout);
          callback(currentBeat);
        }, delayMs);
        this.pendingCallbacks.add(timeout);
      }

      this.tick += 1;
      this.nextTickAt += secondsPerTick;
    }
  }
}
