import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/engine';
import { useMicListener } from '../audio/useMicListener';
import { getChord } from '../domain/chords';
import {
  buildCurriculum,
  buildModules,
  buildTimeline,
  findExercise,
  type Exercise,
} from '../domain/curriculum';
import type { Tuning } from '../domain/fretboard';
import { midiToLabel } from '../domain/pitch';
import {
  applyLatencyOffset,
  describeMisses,
  describeWrongPitches,
  expectedNotesFrom,
  recommendedBpm,
  scorePerformance,
  type Detection,
  type PerformanceScore,
} from '../domain/scoring';
import type { Timbre } from '../domain/timbre';
import { ChordDiagram } from './ChordDiagram';
import { Fretboard } from './Fretboard';
import { GuitarStage } from './GuitarStage';
import { LatencyControl } from './LatencyControl';
import { useWakeLock } from './useWakeLock';

const COUNT_IN_BEATS = 4;

type Phase = 'idle' | 'count-in' | 'running' | 'done';

export interface PracticeCompleteInput {
  readonly exerciseId: string;
  readonly bpm: number;
  readonly score: PerformanceScore;
}

export interface PracticeProps {
  readonly tuning: Tuning;
  readonly timbre: Timbre;
  readonly showNoteNames: boolean;
  readonly onPlayMidis: (midis: readonly number[]) => void;
  readonly onComplete: (input: PracticeCompleteInput) => void;
  /** Esercizio suggerito dalla pagina Progressi (se presente). */
  readonly focusExerciseId?: string | null;
  readonly latencyOffsetMs: number;
  readonly onLatencyChange: (value: number) => void;
}

export function Practice({
  tuning,
  timbre,
  showNoteNames,
  onPlayMidis,
  onComplete,
  focusExerciseId = null,
  latencyOffsetMs,
  onLatencyChange,
}: PracticeProps) {
  const exercises = useMemo(() => buildCurriculum(tuning), [tuning]);
  const modules = useMemo(() => buildModules(), []);
  const [selectedId, setSelectedId] = useState<string>(
    focusExerciseId ?? exercises[0]?.id ?? 'corde-aperte',
  );
  const exercise: Exercise = findExercise(exercises, selectedId) ?? exercises[0];

  const [bpm, setBpm] = useState(exercise.bpm);
  const [phase, setPhase] = useState<Phase>('idle');
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [result, setResult] = useState<PerformanceScore | null>(null);
  const [unscored, setUnscored] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [live, setLive] = useState<{ midi: number; cents: number } | null>(null);
  const [guitarPulse, setGuitarPulse] = useState(0);

  // Count-in ed esecuzione: lo schermo non deve spegnersi mentre si suona.
  useWakeLock(phase === 'count-in' || phase === 'running');

  const timeline = useMemo(() => buildTimeline(exercise, bpm), [exercise, bpm]);
  const startRef = useRef(0);
  const countInMsRef = useRef(0);
  const lastBeatRef = useRef(-1);
  const detectionsRef = useRef<Detection[]>([]);
  const phaseRef = useRef<Phase>('idle');
  const micStatusRef = useRef<string>('off');
  const finishRef = useRef<() => void>(() => undefined);

  const mic = useMicListener({
    onOnset: (onset) => {
      if (phaseRef.current !== 'running') return;
      detectionsRef.current.push({
        midi: onset.midi,
        timeMs: onset.timeMs - startRef.current - countInMsRef.current,
        confidence: onset.clarity,
      });
    },
    onFrame: (frame) => setLive(frame ? { midi: frame.midi, cents: frame.cents } : null),
  });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    micStatusRef.current = mic.status;
  }, [mic.status]);

  useEffect(() => {
    if (focusExerciseId) setSelectedId(focusExerciseId);
  }, [focusExerciseId]);

  // Ogni passo dell'esercizio fa vibrare la chitarra: anche chi non la suona
  // vede dove si muovono la mano e le corde.
  useEffect(() => {
    if (currentIndex >= 0) setGuitarPulse((value) => value + 1);
  }, [currentIndex]);

  useEffect(() => {
    setBpm(exercise.bpm);
    setPhase('idle');
    setResult(null);
    setUnscored(false);
    setCurrentIndex(-1);
    setLive(null);
  }, [exercise.id, exercise.bpm]);


  const finish = useCallback(() => {
    if (micStatusRef.current !== 'ready') {
      setResult(null);
      setUnscored(true);
      setPhase('done');
      return;
    }
    const expected = expectedNotesFrom(timeline);
    const score = scorePerformance(
      expected,
      applyLatencyOffset(detectionsRef.current, latencyOffsetMs),
      { timingWindowMs: Math.max(120, timeline.beatMs * 0.45) },
    );
    setResult(score);
    setUnscored(false);
    setPhase('done');
    onComplete({ exerciseId: exercise.id, bpm, score });
  }, [timeline, exercise.id, bpm, onComplete, latencyOffsetMs]);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  // Orologio dell'esercizio: count-in, metronomo, avanzamento degli step.
  useEffect(() => {
    if (phase !== 'count-in' && phase !== 'running') return;
    let raf = 0;
    let localPhase: Phase = phase;
    const beatMs = 60000 / bpm;
    const countInMs = COUNT_IN_BEATS * beatMs;

    const tick = () => {
      const elapsed = performance.now() - startRef.current;
      if (elapsed >= 0) {
        const beat = Math.floor(elapsed / beatMs);
        if (beat !== lastBeatRef.current) {
          lastBeatRef.current = beat;
          audioEngine.click(beat % COUNT_IN_BEATS === 0);
        }
      }
      if (localPhase === 'count-in' && elapsed >= countInMs) {
        localPhase = 'running';
        setPhase('running');
      }
      if (localPhase === 'running') {
        const relative = elapsed - countInMs;
        if (relative >= 0) {
          const index = Math.min(
            timeline.steps.length - 1,
            Math.floor(relative / timeline.stepMs),
          );
          setCurrentIndex((previous) => (previous === index ? previous : index));
        }
        if (relative > timeline.totalMs + 350) {
          finishRef.current();
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, bpm, timeline]);

  const start = async () => {
    try {
      setAudioError(null);
      await audioEngine.ensureContext();
    } catch (cause) {
      setAudioError(cause instanceof Error ? cause.message : 'Audio non disponibile.');
      return;
    }
    detectionsRef.current = [];
    mic.reset();
    setResult(null);
    setUnscored(false);
    setCurrentIndex(-1);
    lastBeatRef.current = -1;
    const beatMs = 60000 / bpm;
    countInMsRef.current = COUNT_IN_BEATS * beatMs;
    startRef.current = performance.now() + 120;
    setPhase('count-in');
  };

  const abort = () => {
    setPhase('idle');
    setCurrentIndex(-1);
  };

  const playDemo = async () => {
    try {
      const context = await audioEngine.ensureContext();
      const startAt = context.currentTime + 0.15;
      timeline.steps.forEach(({ step, startMs }) => {
        audioEngine.playMidis(step.midis, {
          when: startAt + startMs / 1000,
          timbre,
          strumMs: step.kind === 'chord' ? 22 : 0,
          gain: step.kind === 'chord' ? 0.075 : 0.17,
        });
      });
      setGuitarPulse((value) => value + 1);
    } catch (cause) {
      setAudioError(cause instanceof Error ? cause.message : 'Audio non disponibile.');
    }
  };

  const activeStep = currentIndex >= 0 ? timeline.steps[currentIndex] : null;
  const activeChord = activeStep?.step.chordId ? getChord(activeStep.step.chordId) : undefined;
  const nextChord = (() => {
    for (let offset = 1; offset <= timeline.steps.length; offset++) {
      const candidate = timeline.steps[(currentIndex + offset + timeline.steps.length) % timeline.steps.length];
      if (candidate?.step.chordId) return getChord(candidate.step.chordId);
    }
    return undefined;
  })();

  const busy = phase === 'count-in' || phase === 'running';
  const suggestion = result ? recommendedBpm(result.totalScore, bpm) : bpm;

  return (
    <section className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Allenamento</p>
          <h2>Pratica guidata</h2>
          <p className="page__lede">
            Count-in di quattro battiti, guida visiva sulla tastiera e valutazione nota per nota dal
            microfono. Il microfono è opzionale: senza, l’esercizio funziona come guida ritmica.
          </p>
        </div>
      </header>

      <div className="practice-layout">
        <nav className="practice-nav" aria-label="Curricolo">
          {modules.map((module) => (
            <div key={module.id} className="practice-nav__module">
              <h3>{module.title}</h3>
              <p className="fineprint">{module.summary}</p>
              <ul>
                {module.exerciseIds
                  .map((id) => findExercise(exercises, id))
                  .filter((item): item is Exercise => Boolean(item))
                  .map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={item.id === exercise.id ? 'exercise-link is-active' : 'exercise-link'}
                        onClick={() => setSelectedId(item.id)}
                        disabled={busy}
                      >
                        <span className={`level-dot level-dot--${item.level}`} aria-hidden="true" />
                        <span>{item.title}</span>
                        <span className="exercise-link__bpm">{item.bpm}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="practice-main">
          <div className="panel practice-head">
            <div>
              <div className="practice-head__badges">
                <span className="badge">Livello {exercise.level}</span>
                <span className="badge">
                  {exercise.instrument === 'entrambe'
                    ? 'Acustica + elettrica'
                    : exercise.instrument === 'acustica'
                      ? 'Acustica'
                      : 'Elettrica'}
                </span>
                <span className="badge">{exercise.steps.length} step</span>
              </div>
              <h3>{exercise.title}</h3>
              <p className="muted">{exercise.description}</p>
              <p className="focus">Obiettivo: {exercise.focus}</p>
            </div>
            <div className="practice-head__tempo">
              <label className="field field--range">
                <span>BPM {bpm}</span>
                <input
                  type="range"
                  min={40}
                  max={200}
                  value={bpm}
                  disabled={busy}
                  onChange={(event) => setBpm(Number(event.target.value))}
                />
              </label>
              <button
                type="button"
                className="button button--primary"
                onClick={busy ? abort : start}
              >
                {busy ? 'Interrompi' : 'Avvia esercizio'}
              </button>
              <button type="button" className="button" onClick={playDemo} disabled={busy}>
                Ascolta demo
              </button>
              <LatencyControl value={latencyOffsetMs} onChange={onLatencyChange} />
            </div>
          </div>

          <div className="panel mic-panel">
            <div>
              <strong>Microfono</strong>
              <p className="fineprint">
                {mic.status === 'ready'
                  ? live
                    ? `In ascolto · ${midiToLabel(live.midi)} (${live.cents > 0 ? '+' : ''}${live.cents} cent)`
                    : 'In ascolto: suona una nota.'
                  : 'Attiva il microfono per ottenere il punteggio. Audio elaborato solo in locale, nessun dato inviato.'}
              </p>
            </div>
            {mic.status === 'ready' ? (
              <span className="status status--ok">Attivo</span>
            ) : (
              <button type="button" className="button" onClick={mic.enable}>
                Attiva microfono
              </button>
            )}
          </div>

          {mic.error ? <p className="alert">{mic.error}</p> : null}
          {audioError ? <p className="alert">{audioError}</p> : null}

          <div className="stage">
            <div className="stage__meter" aria-hidden="true">
              <span className={phase === 'count-in' ? 'meter meter--count' : 'meter'}>
                {phase === 'count-in'
                  ? 'Count-in'
                  : phase === 'running'
                    ? `Step ${currentIndex + 1}/${timeline.steps.length}`
                    : phase === 'done'
                      ? 'Completato'
                      : 'Pronto'}
              </span>
            </div>

            <GuitarStage
              tuning={tuning}
              instrument={exercise.instrument === 'elettrica' ? 'elettrica' : 'acustica'}
              chord={activeChord ?? null}
              signal={guitarPulse}
              onPluck={(midi) => onPlayMidis([midi])}
              onStrum={(midis) => onPlayMidis(midis)}
            />

            <Fretboard
              tuning={tuning}
              highlighted={activeStep?.step.positions ?? []}
              detectedMidi={live?.midi ?? null}
              showNoteNames={showNoteNames}
              onNote={(midi) => {
                setGuitarPulse((value) => value + 1);
                onPlayMidis([midi]);
              }}
            />

            <div className="stage__chord">
              {activeChord ? <ChordDiagram chord={activeChord} /> : null}
              {nextChord && nextChord.id !== activeChord?.id ? (
                <div className="stage__next">
                  <span className="fineprint">Prossimo accordo</span>
                  <ChordDiagram chord={nextChord} />
                </div>
              ) : null}
            </div>
          </div>

          <div className="tab-strip" role="list" aria-label="Sequenza dell’esercizio">
            {timeline.steps.map(({ step, index }) => (
              <span
                key={`${step.label}-${index}`}
                role="listitem"
                className={[
                  'tab-chip',
                  step.kind === 'chord' ? 'tab-chip--chord' : '',
                  index === currentIndex ? 'is-active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {step.label}
              </span>
            ))}
          </div>

          {phase === 'done' ? (
            <div className="panel results">
              {result ? (
                <>
                  <div className="results__head">
                    <div>
                      <p className="eyebrow">Risultato</p>
                      <h3>{result.grade}</h3>
                      <p className="stars" aria-label={`${result.stars} stelle su 3`}>
                        {'★'.repeat(result.stars)}
                        <span className="stars__empty">{'★'.repeat(3 - result.stars)}</span>
                      </p>
                    </div>
                    <div className="results__score">{result.totalScore}</div>
                  </div>

                  <dl className="metrics">
                    <div>
                      <dt>Note corrette</dt>
                      <dd>
                        {result.hits}/{result.noteResults.length} ({result.accuracyPct}%)
                      </dd>
                    </div>
                    <div>
                      <dt>Timing</dt>
                      <dd>
                        {result.timingScore}/100
                        {result.meanAbsOffsetMs !== null
                          ? ` · scarto medio ${result.meanAbsOffsetMs} ms`
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt>Note mancate</dt>
                      <dd>{result.misses}</dd>
                    </div>
                    <div>
                      <dt>Altezza sbagliata</dt>
                      <dd>{result.wrongPitches}</dd>
                    </div>
                  </dl>

                  {describeMisses(result).length > 0 ? (
                    <p className="fineprint">
                      Da rivedere: {describeMisses(result).join(', ')}
                    </p>
                  ) : null}
                  {describeWrongPitches(result).length > 0 ? (
                    <p className="fineprint">
                      Note diverse da quelle attese: {describeWrongPitches(result).join(', ')}
                    </p>
                  ) : null}

                  <p className="tip">
                    {suggestion === bpm
                      ? `Tempo adeguato: mantieni ${bpm} BPM e ripeti due volte di fila con lo stesso risultato.`
                      : suggestion < bpm
                        ? `Riduci a ${suggestion} BPM: la pulizia viene prima della velocità.`
                        : `Puoi salire a ${suggestion} BPM: il margine c’è.`}
                  </p>

                  <div className="button-row">
                    <button type="button" className="button button--primary" onClick={start}>
                      Riprova
                    </button>
                    <button type="button" className="button" onClick={playDemo}>
                      Ascolta demo
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h3>Sessione completata senza valutazione</h3>
                  <p className="muted">
                    {unscored
                      ? 'Il microfono non era attivo: nessun punteggio registrato, così i progressi restano onesti. Puoi ripetere con il microfono attivo.'
                      : 'Nessun dato disponibile.'}
                  </p>
                  <div className="button-row">
                    <button type="button" className="button button--primary" onClick={start}>
                      Riprova
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {activeStep?.step.kind === 'chord' ? (
            <p className="fineprint">
              Negli esercizi di accordo il microfono verifica la classe armonica (le note
              dell’accordo), non la pressione di ogni singola corda: per quello usa l’esercizio di
              arpeggio o l’accordatore.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
