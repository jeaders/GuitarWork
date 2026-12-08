import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_BPM, MIN_BPM } from '../domain/curriculum';
import { audioEngine } from '../audio/engine';
import { Metronome, type Subdivision } from '../audio/metronome';
import { useWakeLock } from './useWakeLock';

export interface MetronomePanelProps {
  readonly bpm: number;
  readonly onBpmChange: (bpm: number) => void;
}

const BEAT_OPTIONS = [2, 3, 4, 6] as const;

export function MetronomePanel({ bpm, onBpmChange }: MetronomePanelProps) {
  const metronomeRef = useRef<Metronome | null>(null);
  if (metronomeRef.current === null) metronomeRef.current = new Metronome(audioEngine);

  const [running, setRunning] = useState(false);
  const [beatsPerBar, setBeatsPerBar] = useState<number>(4);
  const [subdivision, setSubdivision] = useState<Subdivision>(1);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const tapsRef = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);

  // Con il metronomo in corsa lo schermo resta acceso.
  useWakeLock(running);

  const stop = useCallback(() => {
    metronomeRef.current?.stop();
    setRunning(false);
    setActiveBeat(-1);
  }, []);

  useEffect(() => () => metronomeRef.current?.stop(), []);

  const toggle = async () => {
    const metronome = metronomeRef.current;
    if (!metronome) return;
    if (running) {
      stop();
      return;
    }
    try {
      setError(null);
      await metronome.start({
        bpm,
        beatsPerBar,
        subdivision,
        onBeat: (beat) => setActiveBeat(beat),
      });
      setRunning(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossibile avviare l’audio.');
      setRunning(false);
    }
  };

  const changeBpm = (value: number) => {
    const clamped = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(value)));
    onBpmChange(clamped);
    metronomeRef.current?.setBpm(clamped);
  };

  const tap = () => {
    const now = performance.now();
    const taps = tapsRef.current.filter((timestamp) => now - timestamp < 2500);
    taps.push(now);
    tapsRef.current = taps.slice(-6);
    setTapCount(tapsRef.current.length);
    if (tapsRef.current.length >= 2) {
      const intervals = tapsRef.current.slice(1).map((timestamp, index) => timestamp - tapsRef.current[index]);
      const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
      if (average > 0) changeBpm(60000 / average);
    }
  };

  return (
    <section className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Ritmo</p>
          <h2>Metronomo</h2>
          <p className="page__lede">
            Scheduling anticipato sull’orologio audio: i click non dipendono dal timer del browser,
            quindi restano stabili anche con la scheda in background.
          </p>
        </div>
      </header>

      <div className="metronome">
        <div className="metronome__display">
          <span className="metronome__bpm">{bpm}</span>
          <span className="metronome__unit">BPM</span>
        </div>

        <div className="metronome__beats" aria-hidden="true">
          {Array.from({ length: beatsPerBar }, (_, index) => (
            <span
              key={index}
              className={[
                'beat-dot',
                index === 0 ? 'beat-dot--accent' : '',
                running && activeBeat === index ? 'is-active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          ))}
        </div>

        <label className="field field--range">
          <span>Tempo</span>
          <input
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            step={1}
            value={bpm}
            onChange={(event) => changeBpm(Number(event.target.value))}
            aria-label="Battiti al minuto"
          />
        </label>

        <div className="button-row button-row--center">
          <button type="button" className="button button--ghost" onClick={() => changeBpm(bpm - 1)}>
            −1
          </button>
          <button type="button" className="button button--ghost" onClick={() => changeBpm(bpm - 5)}>
            −5
          </button>
          <button type="button" className="button button--primary button--wide" onClick={toggle}>
            {running ? 'Ferma' : 'Avvia'}
          </button>
          <button type="button" className="button button--ghost" onClick={() => changeBpm(bpm + 5)}>
            +5
          </button>
          <button type="button" className="button button--ghost" onClick={() => changeBpm(bpm + 1)}>
            +1
          </button>
        </div>

        <div className="metronome__settings">
          <div className="segmented" role="group" aria-label="Battiti per battuta">
            {BEAT_OPTIONS.map((value) => (
              <button
                key={value}
                type="button"
                className={beatsPerBar === value ? 'segmented__item is-active' : 'segmented__item'}
                onClick={() => {
                  setBeatsPerBar(value);
                  metronomeRef.current?.setBeatsPerBar(value);
                }}
              >
                {value}/4
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Suddivisione">
            {([1, 2, 4] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={subdivision === value ? 'segmented__item is-active' : 'segmented__item'}
                onClick={() => {
                  setSubdivision(value);
                  metronomeRef.current?.setSubdivision(value);
                }}
              >
                {value === 1 ? 'Quarti' : value === 2 ? 'Ottavi' : 'Sedicesimi'}
              </button>
            ))}
          </div>
          <button type="button" className="button" onClick={tap}>
            Tap tempo{tapCount >= 2 ? ` (${tapCount})` : ''}
          </button>
        </div>

        {error ? <p className="alert">{error}</p> : null}

        <p className="fineprint">
          Suggerimento: 60 BPM = un battito al secondo. Per un esercizio nuovo parti al 60–70% del
          tempo obiettivo e sali di 5 BPM solo quando suoni pulito per due giri completi.
        </p>
      </div>
    </section>
  );
}
