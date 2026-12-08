/**
 * Base del play-along.
 *
 * L'arrangiamento è un DATO (`buildBackingPattern`): una lista di eventi con
 * offset in millisecondi dall'inizio del giro. Il scheduler si limita a
 * collocarli sull'orologio dell'AudioContext con look-ahead. Così il pattern
 * è testabile senza audio e la riproduzione resta precisa.
 */

import { getChord, shapeToMidis } from '../domain/chords';
import type { Tuning } from '../domain/fretboard';
import { barMs, barsPerLoop, loopMs, type Progression } from '../domain/progressions';
import type { Timbre } from '../domain/timbre';
import type { AudioEngine } from './engine';

export type BackingEventKind = 'chord' | 'bass' | 'kick' | 'hat' | 'snare';

export interface BackingEvent {
  readonly kind: BackingEventKind;
  /** Millisecondi dall'inizio del giro. */
  readonly offsetMs: number;
  readonly midis: readonly number[];
  readonly gain: number;
  readonly accent: boolean;
  /** true = nota corta (palm mute). */
  readonly short: boolean;
}

/** MIDI più grave con la classe di altezza richiesta (default Mi1 = 28). */
export function bassMidiFor(rootPc: number, floorMidi = 28): number {
  const offset = ((rootPc - (floorMidi % 12)) + 12) % 12;
  return floorMidi + offset;
}

/** Arrangiamento completo di un giro, ordinato per tempo. */
export function buildBackingPattern(
  progression: Progression,
  bpm: number,
  tuning: Tuning,
): BackingEvent[] {
  const barDuration = barMs(progression, bpm);
  const beats = progression.beatsPerBar;
  const beatDuration = barDuration / beats;
  const totalBars = barsPerLoop(progression);
  const events: BackingEvent[] = [];

  for (let bar = 0; bar < totalBars; bar++) {
    const chordId = progression.chords[Math.floor(bar / progression.barsPerChord) % progression.chords.length];
    const chord = getChord(chordId);
    if (!chord) throw new Error(`Accordo sconosciuto nel giro: ${chordId}`);
    const midis = shapeToMidis(chord, tuning);
    const bass = bassMidiFor(chord.rootPc);
    const barStart = bar * barDuration;

    const kick = (beat: number, gain = 0.5) =>
      events.push({ kind: 'kick', offsetMs: barStart + beat * beatDuration, midis: [], gain, accent: beat === 0, short: true });
    const snare = (beat: number) =>
      events.push({ kind: 'snare', offsetMs: barStart + beat * beatDuration, midis: [], gain: 0.16, accent: false, short: true });
    const hat = (offsetMs: number, gain: number) =>
      events.push({ kind: 'hat', offsetMs, midis: [], gain, accent: false, short: true });
    const bassNote = (beat: number, gain: number, octaveUp = false) =>
      events.push({
        kind: 'bass',
        offsetMs: barStart + beat * beatDuration,
        midis: [octaveUp ? bass + 12 : bass],
        gain,
        accent: beat === 0,
        short: false,
      });

    switch (progression.feel) {
      case 'strum': {
        for (let beat = 0; beat < beats; beat++) {
          events.push({
            kind: 'chord',
            offsetMs: barStart + beat * beatDuration,
            midis,
            gain: beat === 0 ? 0.085 : 0.058,
            accent: beat === 0,
            short: false,
          });
          hat(barStart + beat * beatDuration, beat % 2 === 0 ? 0.075 : 0.05);
        }
        bassNote(0, 0.26);
        if (beats >= 4) bassNote(2, 0.22, true);
        kick(0);
        if (beats >= 4) kick(2, 0.4);
        snare(1);
        if (beats >= 4) snare(3);
        break;
      }
      case 'ballad': {
        events.push({ kind: 'chord', offsetMs: barStart, midis, gain: 0.09, accent: true, short: false });
        if (beats >= 4) {
          events.push({
            kind: 'chord',
            offsetMs: barStart + 2 * beatDuration,
            midis,
            gain: 0.055,
            accent: false,
            short: false,
          });
        }
        bassNote(0, 0.24);
        if (beats >= 4) bassNote(2, 0.19);
        for (let beat = 0; beat < beats; beat++) hat(barStart + beat * beatDuration, 0.05);
        kick(0);
        snare(beats >= 4 ? 2 : 1);
        break;
      }
      case 'power': {
        const eighths = beats * 2;
        for (let eighth = 0; eighth < eighths; eighth++) {
          events.push({
            kind: 'chord',
            offsetMs: barStart + (eighth * beatDuration) / 2,
            midis,
            gain: eighth % 2 === 0 ? 0.075 : 0.048,
            accent: eighth % 4 === 0,
            short: true,
          });
        }
        for (let beat = 0; beat < beats; beat++) bassNote(beat, 0.24);
        kick(0);
        if (beats >= 4) kick(2, 0.42);
        snare(1);
        if (beats >= 4) snare(3);
        for (let eighth = 0; eighth < eighths; eighth++) {
          hat(barStart + (eighth * beatDuration) / 2, eighth % 2 === 0 ? 0.06 : 0.035);
        }
        break;
      }
    }
  }

  return events.sort((a, b) => a.offsetMs - b.offsetMs);
}

export interface BackingOptions {
  readonly progression: Progression;
  readonly bpm: number;
  readonly timbre: Timbre;
  readonly tuning: Tuning;
  readonly countInBeats?: number;
  /** false = solo click del metronomo, senza accordi/basso/batteria. */
  readonly withChords?: boolean;
}

export interface BackingHandle {
  readonly musicStartAudio: number;
  readonly countInMs: number;
  readonly barMs: number;
  readonly beatMs: number;
  readonly loopMs: number;
  readonly pattern: readonly BackingEvent[];
}

const LOOKAHEAD_SEC = 0.3;
const SCHEDULER_MS = 30;

export class BackingTrack {
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextLoopAt = 0;
  private pattern: BackingEvent[] = [];
  private loopDurationMs = 0;
  private beatDurationMs = 600;
  private beatsPerBarValue = 4;
  private timbreValue: Timbre = 'acustica';

  constructor(private readonly engine: AudioEngine) {}

  isRunning(): boolean {
    return this.timer !== null;
  }

  async start(options: BackingOptions): Promise<BackingHandle> {
    this.stop();
    const context = await this.engine.ensureContext();
    const beatMs = 60000 / options.bpm;
    const barDuration = barMs(options.progression, options.bpm);
    this.beatDurationMs = beatMs;
    this.beatsPerBarValue = options.progression.beatsPerBar;
    this.loopDurationMs = loopMs(options.progression, options.bpm);
    this.timbreValue = options.timbre;
    this.pattern =
      options.withChords === false
        ? []
        : buildBackingPattern(options.progression, options.bpm, options.tuning);

    const countInBeats = Math.max(0, options.countInBeats ?? 4);
    const leadSec = 0.1;
    for (let beat = 0; beat < countInBeats; beat++) {
      this.engine.click(
        beat === 0,
        context.currentTime + leadSec + (beat * beatMs) / 1000,
      );
    }

    const musicStart = context.currentTime + leadSec + (countInBeats * beatMs) / 1000;
    this.nextLoopAt = musicStart;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), SCHEDULER_MS);

    return {
      musicStartAudio: musicStart,
      countInMs: countInBeats * beatMs,
      barMs: barDuration,
      beatMs,
      loopMs: this.loopDurationMs,
      pattern: this.pattern,
    };
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private schedule(): void {
    const context = this.engine.contextForScheduling();
    if (!context) return;
    const loopSec = this.loopDurationMs / 1000;
    if (loopSec <= 0) return;

    while (this.nextLoopAt < context.currentTime + LOOKAHEAD_SEC) {
      if (this.pattern.length === 0) {
        const beatsInLoop = Math.round(this.loopDurationMs / this.beatDurationMs);
        for (let beat = 0; beat < beatsInLoop; beat++) {
          this.engine.click(
            beat % this.beatsPerBarValue === 0,
            this.nextLoopAt + (beat * this.beatDurationMs) / 1000,
          );
        }
      } else {
        for (const event of this.pattern) {
          const when = this.nextLoopAt + event.offsetMs / 1000;
          switch (event.kind) {
            case 'chord':
              this.engine.playMidis(event.midis, {
                when,
                timbre: this.timbreValue,
                gain: event.gain,
                strumMs: event.short ? 0 : 16,
                durationSec: event.short ? 0.5 : undefined,
              });
              break;
            case 'bass':
              this.engine.playMidis(event.midis, {
                when,
                timbre: 'elettrica',
                kind: 'basso',
                gain: event.gain,
                durationSec: 1.1,
              });
              break;
            case 'kick':
              this.engine.playKick(when, event.gain);
              break;
            case 'snare':
              this.engine.playSnare(when, event.gain);
              break;
            case 'hat':
              this.engine.playHat(when, event.accent, event.gain);
              break;
          }
        }
      }
      this.nextLoopAt += loopSec;
    }
  }
}
