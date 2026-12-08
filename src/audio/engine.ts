/**
 * Motore audio dell'app. Un solo AudioContext per pagina (creato al primo
 * gesto utente, come richiedono i browser moderni) e cache dei campioni.
 *
 * Oltre alla chitarra (acustica/elettrica) espone un voce di basso e tre
 * percussioni sintetizzate, usate dalla base del play-along: nessun campione
 * esterno, tutto generato in locale.
 */

import type { Timbre } from '../domain/timbre';
import { mulberry32, renderPluckSamples } from './synth';

export type VoiceKind = 'chitarra' | 'basso';

export interface PlayOptions {
  /** Istante AudioContext in cui iniziare (default: adesso). */
  readonly when?: number;
  /** Millisecondi fra le corde di un accordo (0 = plettrata simultanea). */
  readonly strumMs?: number;
  readonly direction?: 'down' | 'up';
  readonly gain?: number;
  readonly timbre?: Timbre;
  /** Durata del campione: 0,5 s dà l'effetto palm mute. */
  readonly durationSec?: number;
  readonly kind?: VoiceKind;
}

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const legacy = window as unknown as { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? legacy.webkitAudioContext ?? null;
}

export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();

  /** Crea (una sola volta) il contesto audio. Da chiamare su gesto utente. */
  async ensureContext(): Promise<AudioContext> {
    if (this.context) {
      if (this.context.state === 'suspended') await this.context.resume();
      return this.context;
    }
    const Constructor = resolveAudioContextConstructor();
    if (!Constructor) {
      throw new Error('Web Audio API non disponibile in questo browser.');
    }
    const context = new Constructor({ latencyHint: 'interactive' });
    const master = context.createGain();
    master.gain.value = 0.9;
    master.connect(context.destination);
    this.context = context;
    this.master = master;
    if (context.state === 'suspended') await context.resume();
    return context;
  }

  isReady(): boolean {
    return this.context !== null;
  }

  now(): number {
    return this.context?.currentTime ?? 0;
  }

  /** Contesto per lo scheduling (metronomo, base). Null finché non è inizializzato. */
  contextForScheduling(): AudioContext | null {
    return this.context;
  }

  sampleRate(): number {
    return this.context?.sampleRate ?? 44100;
  }

  private bufferFor(midi: number, timbre: Timbre, durationSec?: number): AudioBuffer {
    const context = this.context;
    if (!context) throw new Error('AudioEngine: contesto audio non inizializzato.');
    const key = `${timbre}:${midi}:${context.sampleRate}:${durationSec ?? 'auto'}`;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const samples = renderPluckSamples(context.sampleRate, midi, {
      timbre,
      durationSec,
    });
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.getChannelData(0).set(samples);
    this.buffers.set(key, buffer);
    return buffer;
  }

  /** Suona una o più note (accordo) con la catena di filtri del timbro scelto. */
  playMidis(midis: readonly number[], options: PlayOptions = {}): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const timbre = options.timbre ?? 'acustica';
    const kind = options.kind ?? 'chitarra';
    const start = options.when ?? context.currentTime;
    const strumMs = options.strumMs ?? 0;
    const direction = options.direction ?? 'down';
    const fallbackGain = kind === 'basso' ? 0.26 : midis.length > 2 ? 0.1 : 0.18;
    const gain = options.gain ?? fallbackGain;

    const ordered = direction === 'down' ? [...midis] : [...midis].reverse();
    ordered.forEach((midi, index) => {
      const when = start + (index * strumMs) / 1000;
      this.playVoice(midi, when, gain, timbre, kind, options.durationSec);
    });
  }

  private playVoice(
    midi: number,
    when: number,
    gain: number,
    timbre: Timbre,
    kind: VoiceKind,
    durationSec?: number,
  ): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const source = context.createBufferSource();
    source.buffer = this.bufferFor(midi, timbre, durationSec);

    const amp = context.createGain();
    amp.gain.value = gain;

    if (kind === 'basso') {
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 30;
      const body = context.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 90;
      body.Q.value = 1;
      body.gain.value = 3;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 900;
      source.connect(highpass).connect(body).connect(lowpass).connect(amp);
    } else if (timbre === 'elettrica') {
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 80;
      const presence = context.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 1500;
      presence.Q.value = 1;
      presence.gain.value = 3;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 6500;
      source.connect(highpass).connect(presence).connect(lowpass).connect(amp);
    } else {
      const body = context.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 110;
      body.Q.value = 1.1;
      body.gain.value = 3;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 5200;
      source.connect(body).connect(lowpass).connect(amp);
    }

    amp.connect(master);
    source.start(when);
    source.stop(when + source.buffer.duration);
  }

  /** Click del metronomo: onda triangolare con inviluppo molto corto. */
  click(accent: boolean, when?: number, peakGain?: number): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const start = when ?? context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = accent ? 1568 : 988;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain ?? (accent ? 0.3 : 0.16), start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + 0.09);
  }

  private noiseBuffer(): AudioBuffer {
    const context = this.context;
    if (!context) throw new Error('AudioEngine: contesto audio non inizializzato.');
    if (this.noise) return this.noise;
    const length = Math.floor(context.sampleRate * 0.4);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    const random = mulberry32(0x5bd1e995);
    for (let index = 0; index < length; index++) data[index] = random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }

  /** Cassa sintetica: sinusoide con discesa rapida di frequenza. */
  playKick(when?: number, gain = 0.5): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const start = when ?? context.currentTime;
    const oscillator = context.createOscillator();
    const amp = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(150, start);
    oscillator.frequency.exponentialRampToValueAtTime(46, start + 0.13);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
    oscillator.connect(amp).connect(master);
    oscillator.start(start);
    oscillator.stop(start + 0.28);
  }

  /** Rullante: rumore filtrato più un breve corpo tonale. */
  playSnare(when?: number, gain = 0.18): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const start = when ?? context.currentTime;

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer();
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    band.Q.value = 0.8;
    const noiseAmp = context.createGain();
    noiseAmp.gain.setValueAtTime(0.0001, start);
    noiseAmp.gain.exponentialRampToValueAtTime(gain, start + 0.004);
    noiseAmp.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);
    noise.connect(band).connect(noiseAmp).connect(master);
    noise.start(start);
    noise.stop(start + 0.2);

    const body = context.createOscillator();
    const bodyAmp = context.createGain();
    body.type = 'triangle';
    body.frequency.value = 180;
    bodyAmp.gain.setValueAtTime(0.0001, start);
    bodyAmp.gain.exponentialRampToValueAtTime(gain * 0.55, start + 0.003);
    bodyAmp.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
    body.connect(bodyAmp).connect(master);
    body.start(start);
    body.stop(start + 0.1);
  }

  /** Hi-hat: rumore filtrato in alto, inviluppo brevissimo. */
  playHat(when?: number, accent = false, gain = 0.08): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    const start = when ?? context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer();
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 7000;
    const amp = context.createGain();
    const peak = accent ? gain : gain * 0.65;
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(peak, start + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
    source.connect(highpass).connect(amp).connect(master);
    source.start(start);
    source.stop(start + 0.07);
  }

  dispose(): void {
    this.buffers.clear();
    this.noise = null;
    this.master?.disconnect();
    void this.context?.close();
    this.context = null;
    this.master = null;
  }
}

/** Istanza condivisa: un solo contesto audio per tutta l'app. */
export const audioEngine = new AudioEngine();
