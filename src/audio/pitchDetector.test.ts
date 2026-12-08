import { describe, expect, it } from 'vitest';
import { NoteSegmenter, detectPitch, rms } from './pitchDetector';
import { mulberry32 } from './synth';

const SAMPLE_RATE = 44100;

function sine(frequency: number, length = 4096, amplitude = 0.4, sampleRate = SAMPLE_RATE): Float32Array {
  const buffer = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    buffer[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return buffer;
}

function noise(length = 4096, amplitude = 0.3): Float32Array {
  const random = mulberry32(12345);
  const buffer = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    buffer[index] = (random() * 2 - 1) * amplitude;
  }
  return buffer;
}

describe('detectPitch (YIN)', () => {
  it('riconosce il La a 440 Hz', () => {
    const frame = detectPitch(sine(440), SAMPLE_RATE);
    expect(frame).not.toBeNull();
    expect(Math.abs((frame as { frequency: number }).frequency - 440) / 440).toBeLessThan(0.01);
    expect((frame as { confidence: number }).confidence).toBeGreaterThan(0.9);
  });

  it('riconosce le corde gravi (Mi2 82,41 Hz)', () => {
    const frame = detectPitch(sine(82.41, 4096, 0.5), SAMPLE_RATE);
    expect(frame).not.toBeNull();
    expect(Math.abs((frame as { frequency: number }).frequency - 82.41) / 82.41).toBeLessThan(0.02);
  });

  it('riconosce le note acute (Mi4 329,63 Hz)', () => {
    const frame = detectPitch(sine(329.63), SAMPLE_RATE);
    expect(frame).not.toBeNull();
    expect(Math.abs((frame as { frequency: number }).frequency - 329.63) / 329.63).toBeLessThan(0.01);
  });

  it('restituisce null in silenzio', () => {
    expect(detectPitch(new Float32Array(4096), SAMPLE_RATE)).toBeNull();
  });

  it('considera silenzio i segnali troppo deboli', () => {
    expect(detectPitch(sine(440, 4096, 0.001), SAMPLE_RATE)).toBeNull();
  });

  it('non dichiara una frequenza credibile sul rumore bianco', () => {
    const frame = detectPitch(noise(), SAMPLE_RATE);
    expect(frame === null || frame.confidence < 0.7).toBe(true);
  });

  it('rifiuta buffer troppo corti o sample rate invalidi', () => {
    expect(detectPitch(new Float32Array(64), SAMPLE_RATE)).toBeNull();
    expect(detectPitch(sine(440), 0)).toBeNull();
  });

  it('calcola l’RMS', () => {
    expect(rms(new Float32Array(100))).toBe(0);
    expect(rms(sine(440, 1000, 0.5))).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });
});

describe('NoteSegmenter', () => {
  function frame(timeMs: number, midi: number | null, clarity = 0.95) {
    return { timeMs, midi, clarity };
  }

  it('conferma una nota solo dopo N frame coerenti', () => {
    const segmenter = new NoteSegmenter({ minFrames: 3 });
    expect(segmenter.push(frame(0, 64))).toBeNull();
    expect(segmenter.push(frame(16, 64))).toBeNull();
    const onset = segmenter.push(frame(32, 64));
    expect(onset).toEqual({ midi: 64, timeMs: 32, clarity: 0.95 });
  });

  it('non ripete la stessa nota mentre è in corso', () => {
    const segmenter = new NoteSegmenter({ minFrames: 2 });
    segmenter.push(frame(0, 64));
    expect(segmenter.push(frame(16, 64))).not.toBeNull();
    for (let index = 0; index < 20; index++) {
      expect(segmenter.push(frame(32 + index * 16, 64))).toBeNull();
    }
  });

  it('emette una nuova nota dopo il silenzio', () => {
    const segmenter = new NoteSegmenter({ minFrames: 2, releaseFrames: 3 });
    segmenter.push(frame(0, 64));
    segmenter.push(frame(16, 64));
    segmenter.push(frame(32, null, 0));
    segmenter.push(frame(48, null, 0));
    segmenter.push(frame(64, null, 0));
    segmenter.push(frame(80, 64));
    expect(segmenter.push(frame(96, 64))).not.toBeNull();
  });

  it('ignora i frame poco chiari', () => {
    const segmenter = new NoteSegmenter({ minFrames: 2, minClarity: 0.8 });
    segmenter.push(frame(0, 64, 0.4));
    segmenter.push(frame(16, 64, 0.4));
    expect(segmenter.push(frame(32, 64, 0.4))).toBeNull();
  });

  it('emette una nota diversa senza attendere il silenzio', () => {
    const segmenter = new NoteSegmenter({ minFrames: 2 });
    segmenter.push(frame(0, 64));
    segmenter.push(frame(16, 64));
    segmenter.push(frame(32, 67));
    expect(segmenter.push(frame(48, 67))?.midi).toBe(67);
  });

  it('reset azzera lo stato', () => {
    const segmenter = new NoteSegmenter({ minFrames: 2 });
    segmenter.push(frame(0, 64));
    segmenter.push(frame(16, 64));
    segmenter.reset();
    expect(segmenter.push(frame(32, 64))).toBeNull();
  });
});
