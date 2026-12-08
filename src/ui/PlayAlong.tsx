import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackingTrack } from '../audio/backing';
import { audioEngine } from '../audio/engine';
import { useMicListener } from '../audio/useMicListener';
import { getChord, shapePitchClasses } from '../domain/chords';
import type { Tuning } from '../domain/fretboard';
import { midiToLabel, pitchClass } from '../domain/pitch';
import {
  completedBars,
  describeFailedBars,
  evaluatePlayAlong,
  loopsFromBars,
  targetsForBars,
  type PlayAlongReport,
} from '../domain/playAlong';
import {
  PROGRESSIONS,
  barsPerLoop,
  chordIdAtBar,
  getProgression,
} from '../domain/progressions';
import { scalePositions } from '../domain/scales';
import { applyLatencyOffset, type Detection } from '../domain/scoring';
import type { Timbre } from '../domain/timbre';
import { ChordDiagram } from './ChordDiagram';
import { Fretboard } from './Fretboard';
import { GuitarStage } from './GuitarStage';
import { LatencyControl } from './LatencyControl';

type Phase = 'idle' | 'count-in' | 'playing' | 'review';

export interface PlayAlongCompleteInput {
  readonly exerciseId: string;
  readonly bpm: number;
  readonly totalScore: number;
  readonly accuracyPct: number;
  readonly timingScore: number;
}

export interface PlayAlongProps {
  readonly tuning: Tuning;
  readonly timbre: Timbre;
  readonly showNoteNames: boolean;
  readonly onPlayMidis: (midis: readonly number[]) => void;
  readonly onComplete: (input: PlayAlongCompleteInput) => void;
  readonly latencyOffsetMs: number;
  readonly onLatencyChange: (value: number) => void;
}

export function PlayAlong({
  tuning,
  timbre,
  showNoteNames,
  onPlayMidis,
  onComplete,
  latencyOffsetMs,
  onLatencyChange,
}: PlayAlongProps) {
  const backingRef = useRef<BackingTrack | null>(null);
  if (backingRef.current === null) backingRef.current = new BackingTrack(audioEngine);

  const [progressionId, setProgressionId] = useState<string>(PROGRESSIONS[0]?.id ?? 'giro-g-c-d');
  const progression = getProgression(progressionId) ?? PROGRESSIONS[0];
  const [bpm, setBpm] = useState<number>(progression.bpm);
  const [phase, setPhase] = useState<Phase>('idle');
  const [withChords, setWithChords] = useState(true);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [live, setLive] = useState<{ midi: number; cents: number } | null>(null);
  const [barIndex, setBarIndex] = useState(-1);
  const [guitarPulse, setGuitarPulse] = useState(0);
  const [report, setReport] = useState<PlayAlongReport | null>(null);
  const [unscored, setUnscored] = useState(false);

  const perfStartRef = useRef(0);
  const barMsRef = useRef(1000);
  const beatMsRef = useRef(500);
  const detectionsRef = useRef<Detection[]>([]);
  const phaseRef = useRef<Phase>('idle');
  const micStatusRef = useRef<string>('off');

  const mic = useMicListener({
    onOnset: (onset) => {
      if (phaseRef.current !== 'playing') return;
      detectionsRef.current.push({
        midi: onset.midi,
        timeMs: onset.timeMs - perfStartRef.current,
        confidence: onset.clarity,
      });
    },
    onFrame: (frame) => setLive(frame ? { midi: frame.midi, cents: frame.cents } : null),
  });

  const barsInLoop = barsPerLoop(progression);

  useEffect(() => {
    if (barIndex >= 0) setGuitarPulse((value) => value + 1);
  }, [barIndex]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    micStatusRef.current = mic.status;
  }, [mic.status]);

  useEffect(() => {
    setBpm(progression.bpm);
    setReport(null);
    setUnscored(false);
    setBarIndex(-1);
    setPhase('idle');
    backingRef.current?.stop();
  }, [progression.id, progression.bpm]);

  useEffect(() => {
    return () => {
      backingRef.current?.stop();
    };
  }, []);

  // Orologio della sessione: count-in, poi battuta corrente.
  useEffect(() => {
    if (phase !== 'count-in' && phase !== 'playing') return;
    let raf = 0;
    const tick = () => {
      const elapsed = performance.now() - perfStartRef.current;
      if (elapsed < 0) {
        setPhase((current) => (current === 'count-in' ? current : 'count-in'));
      } else {
        setPhase((current) => (current === 'playing' ? current : 'playing'));
        const bar = Math.floor(elapsed / barMsRef.current) % barsInLoop;
        setBarIndex((previous) => (previous === bar ? previous : bar));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, barsInLoop]);

  const start = async () => {
    try {
      setAudioError(null);
      const handle = await backingRef.current?.start({
        progression,
        bpm,
        tuning,
        timbre,
        withChords,
      });
      if (!handle) return;
      const contextNow = audioEngine.now();
      perfStartRef.current =
        performance.now() + Math.max(0, (handle.musicStartAudio - contextNow) * 1000);
      barMsRef.current = handle.barMs;
      beatMsRef.current = handle.beatMs;
      detectionsRef.current = [];
      mic.reset();
      setReport(null);
      setUnscored(false);
      setBarIndex(-1);
      setPhase('count-in');
    } catch (cause) {
      setAudioError(cause instanceof Error ? cause.message : 'Audio non disponibile.');
    }
  };

  const stop = useCallback(() => {
    backingRef.current?.stop();
    const elapsed = performance.now() - perfStartRef.current;
    const bars = completedBars(elapsed, barMsRef.current);
    if (micStatusRef.current === 'ready' && bars > 0) {
      const targets = targetsForBars(progression, tuning, bpm, bars);
      const result = evaluatePlayAlong(
        targets,
        applyLatencyOffset(detectionsRef.current, latencyOffsetMs),
        { beatMs: beatMsRef.current },
      );
      setReport(result);
      setUnscored(false);
      onComplete({
        exerciseId: `suona:${progression.id}`,
        bpm,
        totalScore: result.totalScore,
        accuracyPct: result.accuracyPct,
        timingScore: result.timingScore,
      });
    } else {
      setReport(null);
      setUnscored(true);
    }
    setBarIndex(-1);
    setPhase('review');
  }, [progression, tuning, bpm, onComplete, latencyOffsetMs]);

  const currentChordId = phase === 'playing' && barIndex >= 0 ? chordIdAtBar(progression, barIndex) : null;
  const currentChord = currentChordId ? getChord(currentChordId) : undefined;
  const liveInChord =
    currentChord && live ? shapePitchClasses(currentChord).has(pitchClass(live.midi)) : null;

  const scaleMap = useMemo(
    () =>
      progression.scale
        ? scalePositions(tuning, progression.scale.id, progression.scale.rootPc, 0, 12)
        : [],
    [progression.scale, tuning],
  );

  const busy = phase === 'count-in' || phase === 'playing';
  const loopNumber = barIndex >= 0 ? Math.floor(barIndex / barsInLoop) + 1 : 1;

  return (
    <section className="page">
      <header className="page__header page__header--art">
        <div>
          <p className="eyebrow">Suonare</p>
          <h2>Play-along</h2>
          <p className="page__lede">
            Una base completa — accordi, basso e batteria sintetizzati — su cui suonare davvero.
            Scegli il giro, avvia: la tastiera ti mostra l’accordo, il microfono dice se stai
            tenendo il tempo.
          </p>
        </div>
        <img
          className="page__art"
          src="/images/studio-guitars.jpg"
          alt="Chitarra acustica ed elettrica in un studio caldo"
          width={1248}
          height={832}
          loading="lazy"
        />
      </header>

      {audioError ? <p className="alert">{audioError}</p> : null}

      <div className="playalong-layout">
        <nav className="prog-list" aria-label="Giri armonici">
          {PROGRESSIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === progression.id ? 'prog-card is-active' : 'prog-card'}
              onClick={() => setProgressionId(item.id)}
              disabled={busy}
            >
              <span className="prog-card__title">{item.title}</span>
              <span className="prog-card__sub">{item.subtitle}</span>
              <span className="prog-card__chords">
                {item.chords
                  .map((chordId) => getChord(chordId)?.name ?? chordId)
                  .join(' · ')}
              </span>
              <span className="prog-card__meta">
                {item.bpm} BPM · {item.instrument === 'elettrica' ? 'elettrica' : item.instrument === 'acustica' ? 'acustica' : 'entrambe'}
              </span>
            </button>
          ))}
        </nav>

        <div className="playalong-main">
          <div className="panel playalong-head">
            <div>
              <h3>{progression.title}</h3>
              <p className="muted">{progression.subtitle}</p>
              <p className="tip">{progression.tip}</p>
            </div>
            <div className="playalong-controls">
              <label className="field field--range">
                <span>BPM {bpm}</span>
                <input
                  type="range"
                  min={40}
                  max={180}
                  value={bpm}
                  disabled={busy}
                  onChange={(event) => setBpm(Number(event.target.value))}
                />
              </label>
              <div className="button-row">
                <button
                  type="button"
                  className={busy ? 'button button--danger' : 'button button--primary'}
                  onClick={busy ? stop : start}
                >
                  {busy ? 'Ferma e valuta' : 'Avvia la base'}
                </button>
                {mic.status === 'ready' ? (
                  <span className="status status--ok">Mic attivo</span>
                ) : (
                  <button type="button" className="button" onClick={mic.enable}>
                    Attiva microfono
                  </button>
                )}
              </div>
              <div className="segmented" role="group" aria-label="Contenuto della base">
                <button
                  type="button"
                  className={withChords ? 'segmented__item is-active' : 'segmented__item'}
                  onClick={() => setWithChords(true)}
                  disabled={busy}
                >
                  Base completa
                </button>
                <button
                  type="button"
                  className={!withChords ? 'segmented__item is-active' : 'segmented__item'}
                  onClick={() => setWithChords(false)}
                  disabled={busy}
                >
                  Solo click
                </button>
              </div>
              <LatencyControl value={latencyOffsetMs} onChange={onLatencyChange} />
            </div>
          </div>

          {mic.error ? <p className="alert">{mic.error}</p> : null}

          <div className="panel transport">
            <div className="transport__now">
              <span className="meter">{busy ? `Battuta ${barIndex + 1}` : phase === 'review' ? 'Fine' : 'Pronto'}</span>
              <span className="transport__chord">{currentChord?.name ?? '—'}</span>
              <span className="fineprint">giro {loopNumber}</span>
            </div>
            <div className="transport__live">
              <span className="fineprint">Rilevato</span>
              <strong>{live ? midiToLabel(live.midi) : '—'}</strong>
              {liveInChord === true ? <span className="status status--ok">nell’accordo</span> : null}
              {liveInChord === false ? <span className="status status--ko">fuori</span> : null}
            </div>
            <div className="transport__beats" aria-hidden="true">
              {Array.from({ length: progression.beatsPerBar }, (_, index) => (
                <span key={index} className={index === 0 ? 'beat-dot beat-dot--accent' : 'beat-dot'} />
              ))}
            </div>
          </div>

          <div className="bar-chart" role="list" aria-label="Battute del giro">
            {progression.chords.map((chordId, index) => {
              const chord = getChord(chordId);
              const isCurrent = busy && barIndex >= 0 && Math.floor(barIndex / progression.barsPerChord) % progression.chords.length === index;
              return (
                <div
                  key={`${chordId}-${index}`}
                  role="listitem"
                  className={isCurrent ? 'bar-cell is-current' : 'bar-cell'}
                >
                  <span className="bar-cell__number">{index + 1}</span>
                  <span className="bar-cell__chord">{chord?.name ?? chordId}</span>
                </div>
              );
            })}
          </div>

          <div className="panel playalong-stage">
            <GuitarStage
              tuning={tuning}
              instrument={progression.instrument === 'elettrica' ? 'elettrica' : 'acustica'}
              chord={currentChord ?? null}
              signal={guitarPulse}
              onPluck={(midi) => onPlayMidis([midi])}
              onStrum={(midis) => onPlayMidis(midis)}
            />
            <Fretboard
              tuning={tuning}
              highlighted={scaleMap}
              detectedMidi={live?.midi ?? null}
              showNoteNames={showNoteNames}
              onNote={(midi) => onPlayMidis([midi])}
            />
            <div className="playalong-stage__side">
              {currentChord ? <ChordDiagram chord={currentChord} /> : null}
              {progression.scale ? (
                <p className="fineprint">
                  Scala suggerita: {progression.scale.label}. I punti sulla tastiera sono le note
                  che puoi usare per improvvisare.
                </p>
              ) : (
                <p className="fineprint">
                  Clicca una nota della tastiera per ascoltarla prima di entrare con la chitarra.
                </p>
              )}
            </div>
          </div>

          {withChords ? (
            <p className="headphone">
              Cuffie consigliate: con gli altoparlanti il microfono sente anche la base e il
              punteggio diventa inattendibile. In alternativa scegli “Solo click”.
            </p>
          ) : null}

          {phase === 'review' ? (
            report ? (
              <div className="panel results">
                <div className="results__head">
                  <div>
                    <p className="eyebrow">Sessione</p>
                    <h3>{report.grade}</h3>
                    <p className="stars" aria-label={`${report.stars} stelle su 3`}>
                      {'★'.repeat(report.stars)}
                      <span className="stars__empty">{'★'.repeat(3 - report.stars)}</span>
                    </p>
                  </div>
                  <div className="results__score">{report.totalScore}</div>
                </div>

                <dl className="metrics">
                  <div>
                    <dt>Battute tenute</dt>
                    <dd>
                      {report.matchedBars}/{report.totalBars} ({report.accuracyPct}%)
                    </dd>
                  </div>
                  <div>
                    <dt>Giri completi</dt>
                    <dd>{loopsFromBars(progression, report.totalBars)}</dd>
                  </div>
                  <div>
                    <dt>Cadenza sui battiti</dt>
                    <dd>
                      {report.timingScore}/100
                      {report.meanBeatOffsetMs !== null
                        ? ` · scarto medio ${report.meanBeatOffsetMs} ms`
                        : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Note fuori dal giro</dt>
                    <dd>{report.extraDetections}</dd>
                  </div>
                </dl>

                <div className="bar-results">
                  {report.bars.map((bar) => (
                    <span
                      key={bar.index}
                      className={bar.matched ? 'bar-pill is-ok' : 'bar-pill is-ko'}
                      title={`${bar.chordToneOnsets} attacchi dell'accordo su ${bar.totalOnsets}`}
                    >
                      {bar.index + 1} · {bar.label}
                    </span>
                  ))}
                </div>

                {describeFailedBars(report).length > 0 ? (
                  <p className="fineprint">Da rifare: {describeFailedBars(report).join(', ')}.</p>
                ) : (
                  <p className="fineprint">Tutte le battute tenute: alza il BPM di 5 e ripeti.</p>
                )}

                <div className="button-row">
                  <button type="button" className="button button--primary" onClick={start}>
                    Ripeti il giro
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => setProgressionId(PROGRESSIONS[0]?.id ?? 'giro-g-c-d')}
                  >
                    Cambia giro
                  </button>
                </div>
              </div>
            ) : (
              <div className="panel results">
                <h3>Sessione senza valutazione</h3>
                <p className="muted">
                  {unscored
                    ? 'Il microfono non era attivo o non è stata completata una battuta: nessun punteggio registrato, così i progressi restano onesti.'
                    : 'Nessun dato disponibile.'}
                </p>
                <div className="button-row">
                  <button type="button" className="button button--primary" onClick={start}>
                    Riprova
                  </button>
                </div>
              </div>
            )
          ) : null}
        </div>
      </div>
    </section>
  );
}
