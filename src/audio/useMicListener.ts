/**
 * Ascolto dal microfono, condiviso da Pratica, Accordatore e Play-along.
 *
 * Il hook possiede il ciclo di vita della risorsa (apertura, loop a 60 fps,
 * chiusura allo smontaggio) e consegna due flussi:
 *  - `onOnset`: note segmentate (una per attacco), per il punteggio;
 *  - `onFrame`: altezza corrente con throttle, per la UI live.
 *
 * Le callback vengono lette da un ref aggiornato a ogni render: cambiare
 * handler non riapre il microfono né riavvia il loop. Lo stream invece è stato
 * del hook: quando cambia o il componente si smonta viene chiuso da un effetto,
 * così una richiesta di permesso risolta in ritardo non lascia il microfono
 * acceso.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { nearestPitch } from '../domain/pitch';
import { audioEngine } from './engine';
import { openMicInput, type MicInput } from './mic';
import { NoteSegmenter, detectPitch, type NoteOnset } from './pitchDetector';

export type MicStatus = 'off' | 'ready' | 'error';

export interface MicFrame {
  readonly frequency: number;
  readonly midi: number;
  readonly cents: number;
  readonly confidence: number;
}

export interface UseMicListenerOptions {
  readonly onOnset?: (onset: NoteOnset) => void;
  readonly onFrame?: (frame: MicFrame | null) => void;
  /** Intervallo minimo fra due frame consegnati alla UI (ms). */
  readonly frameIntervalMs?: number;
}

export interface MicListener {
  readonly status: MicStatus;
  readonly error: string | null;
  readonly enable: () => Promise<void>;
  readonly disable: () => void;
  /** Azzera la segmentazione (es. a inizio esercizio). */
  readonly reset: () => void;
}

const DEFAULT_FRAME_INTERVAL_MS = 100;

export function useMicListener(options: UseMicListenerOptions = {}): MicListener {
  const { onOnset, onFrame, frameIntervalMs = DEFAULT_FRAME_INTERVAL_MS } = options;
  const [input, setInput] = useState<MicInput | null>(null);
  const [status, setStatus] = useState<MicStatus>('off');
  const [error, setError] = useState<string | null>(null);
  const [segmenter] = useState(() => new NoteSegmenter());
  const callbacksRef = useRef({ onOnset, onFrame });
  // Identifica la richiesta di apertura corrente: un secondo clic o uno
  // smontaggio la rendono obsoleta e il risultato viene scartato.
  const attemptRef = useRef(0);

  useEffect(() => {
    callbacksRef.current = { onOnset, onFrame };
  }, [onOnset, onFrame]);

  const enable = useCallback(async () => {
    const attempt = ++attemptRef.current;
    try {
      setError(null);
      const context = await audioEngine.ensureContext();
      const next = await openMicInput(context);
      if (attempt !== attemptRef.current) {
        next.close();
        return;
      }
      segmenter.reset();
      setInput(next);
      setStatus('ready');
    } catch (cause) {
      if (attempt !== attemptRef.current) return;
      setStatus('error');
      setError(
        cause instanceof Error ? cause.message : 'Accesso al microfono negato o non disponibile.',
      );
    }
  }, [segmenter]);

  const disable = useCallback(() => {
    attemptRef.current += 1;
    setInput(null);
    setStatus('off');
  }, []);

  const reset = useCallback(() => segmenter.reset(), [segmenter]);

  // Ciclo di analisi: parte con l'input e si ferma quando l'input cambia.
  useEffect(() => {
    if (!input) return;
    const { analyser, sampleRate } = input;
    const buffer = new Float32Array(analyser.fftSize);
    let raf = 0;
    let lastFrameAt = 0;

    const loop = () => {
      analyser.getFloatTimeDomainData(buffer);
      const pitch = detectPitch(buffer, sampleRate);
      const estimate = pitch ? nearestPitch(pitch.frequency) : null;
      const now = performance.now();

      const onset = segmenter.push({
        timeMs: now,
        midi: estimate?.midi ?? null,
        clarity: pitch?.confidence ?? 0,
      });
      if (onset) callbacksRef.current.onOnset?.(onset);

      if (now - lastFrameAt >= frameIntervalMs) {
        lastFrameAt = now;
        callbacksRef.current.onFrame?.(
          pitch && estimate
            ? {
                frequency: pitch.frequency,
                midi: estimate.midi,
                cents: estimate.cents,
                confidence: pitch.confidence,
              }
            : null,
        );
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [input, frameIntervalMs, segmenter]);

  useEffect(() => {
    if (!input) return;
    return () => input.close();
  }, [input]);

  useEffect(
    () => () => {
      attemptRef.current += 1;
    },
    [],
  );

  return { status, error, enable, disable, reset };
}
