import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from './audio/engine';
import { buildCurriculum, buildModules } from './domain/curriculum';
import { TUNINGS, getTuning } from './domain/fretboard';
import { PROGRESSIONS } from './domain/progressions';
import { applySession, resetProgress, updateSettings, type ProgressState } from './domain/storage';
import { TIMBRE_LABEL, type Timbre } from './domain/timbre';
import { readStoredState, writeStoredState } from './state/persistence';
import { ChordLibrary } from './ui/ChordLibrary';
import { MetronomePanel } from './ui/MetronomePanel';
import { PlayAlong, type PlayAlongCompleteInput } from './ui/PlayAlong';
import { Practice, type PracticeCompleteInput } from './ui/Practice';
import { ProgressPanel } from './ui/ProgressPanel';
import { TabIcon } from './ui/TabIcon';
import { Tuner } from './ui/Tuner';

type Tab = 'pratica' | 'suona' | 'accordi' | 'accordatore' | 'metronomo' | 'progressi';

const TABS: ReadonlyArray<{ id: Tab; label: string; hint: string }> = [
  { id: 'pratica', label: 'Pratica', hint: 'Esercizi con valutazione' },
  { id: 'suona', label: 'Suona', hint: 'Play-along con la base' },
  { id: 'accordi', label: 'Accordi', hint: 'Libreria e diagrammi' },
  { id: 'accordatore', label: 'Accordatore', hint: 'Accorda lo strumento' },
  { id: 'metronomo', label: 'Metronomo', hint: 'Tempo e pulsazione' },
  { id: 'progressi', label: 'Progressi', hint: 'Cosa ripassare' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('pratica');
  const [state, setState] = useState<ProgressState>(() => readStoredState());
  const [focusExerciseId, setFocusExerciseId] = useState<string | null>(null);
  const saveFailedRef = useRef(false);

  const tuning = useMemo(() => getTuning(state.settings.tuningId), [state.settings.tuningId]);
  const exercises = useMemo(() => buildCurriculum(tuning), [tuning]);
  const modules = useMemo(() => buildModules(), []);

  useEffect(() => {
    const ok = writeStoredState(state);
    saveFailedRef.current = !ok;
  }, [state]);

  // Sblocca l'AudioContext al primo gesto utile dell'utente.
  useEffect(() => {
    const unlock = () => {
      void audioEngine.ensureContext().catch(() => undefined);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const playMidis = useCallback(
    (midis: readonly number[]) => {
      const timbre = state.settings.timbre;
      void (async () => {
        try {
          await audioEngine.ensureContext();
          audioEngine.playMidis(midis, {
            timbre,
            strumMs: midis.length > 2 ? 26 : 0,
            gain: midis.length > 2 ? 0.085 : 0.2,
          });
        } catch {
          // Nessun audio disponibile: l'interfaccia resta utilizzabile.
        }
      })();
    },
    [state.settings.timbre],
  );

  const playReference = useCallback(
    (midi: number) => {
      playMidis([midi]);
    },
    [playMidis],
  );

  const skillLabels = useMemo(
    () =>
      Object.fromEntries(
        PROGRESSIONS.map(
          (progression) =>
            [`suona:${progression.id}`, `Play-along · ${progression.title}`] as const,
        ),
      ),
    [],
  );

  const handlePlayAlong = useCallback((input: PlayAlongCompleteInput) => {
    setState((previous) =>
      applySession(
        previous,
        {
          exerciseId: input.exerciseId,
          score: input.totalScore,
          accuracyPct: input.accuracyPct,
          timingScore: input.timingScore,
          bpm: input.bpm,
        },
        Date.now(),
      ),
    );
  }, []);

  const handleComplete = useCallback((input: PracticeCompleteInput) => {
    setState((previous) =>
      applySession(
        previous,
        {
          exerciseId: input.exerciseId,
          score: input.score.totalScore,
          accuracyPct: input.score.accuracyPct,
          timingScore: input.score.timingScore,
          bpm: input.bpm,
        },
        Date.now(),
      ),
    );
  }, []);

  const handlePractice = useCallback((exerciseId: string) => {
    setFocusExerciseId(exerciseId);
    setTab('pratica');
  }, []);

  const changeLatency = useCallback((value: number) => {
    setState((previous) => updateSettings(previous, { latencyOffsetMs: value }));
  }, []);

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            ♪
          </span>
          <div>
            <h1>GuitarWork</h1>
            <p>Palestra di chitarra</p>
          </div>
        </div>

        <nav className="rail__nav" aria-label="Sezioni">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'nav-item is-active' : 'nav-item'}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
            >
              <span className="nav-item__label">{item.label}</span>
              <span className="nav-item__hint">{item.hint}</span>
            </button>
          ))}
        </nav>

        <div className="rail__settings">
          <label className="field">
            <span>Accordatura</span>
            <select
              value={state.settings.tuningId}
              onChange={(event) =>
                setState((previous) => updateSettings(previous, { tuningId: event.target.value }))
              }
            >
              {TUNINGS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Timbro</span>
            <select
              value={state.settings.timbre}
              onChange={(event) =>
                setState((previous) =>
                  updateSettings(previous, { timbre: event.target.value as Timbre }),
                )
              }
            >
              {(Object.keys(TIMBRE_LABEL) as Timbre[]).map((timbre) => (
                <option key={timbre} value={timbre}>
                  {TIMBRE_LABEL[timbre]}
                </option>
              ))}
            </select>
          </label>

          <label className="checkbox">
            <input
              type="checkbox"
              checked={state.settings.showNoteNames}
              onChange={(event) =>
                setState((previous) =>
                  updateSettings(previous, { showNoteNames: event.target.checked }),
                )
              }
            />
            <span>Mostra i nomi delle note</span>
          </label>

          <div className="rail__xp">
            <span>{state.xp} XP</span>
            <span>{state.streakDays} gg di serie</span>
          </div>
        </div>
      </aside>

      <main className="main">
        {tab === 'pratica' ? (
          <Practice
            tuning={tuning}
            timbre={state.settings.timbre}
            showNoteNames={state.settings.showNoteNames}
            onPlayMidis={playMidis}
            onComplete={handleComplete}
            focusExerciseId={focusExerciseId}
            latencyOffsetMs={state.settings.latencyOffsetMs}
            onLatencyChange={changeLatency}
          />
        ) : null}

        {tab === 'suona' ? (
          <PlayAlong
            tuning={tuning}
            timbre={state.settings.timbre}
            showNoteNames={state.settings.showNoteNames}
            onPlayMidis={playMidis}
            onComplete={handlePlayAlong}
            latencyOffsetMs={state.settings.latencyOffsetMs}
            onLatencyChange={changeLatency}
          />
        ) : null}

        {tab === 'accordi' ? <ChordLibrary onPlayMidis={playMidis} /> : null}

        {tab === 'accordatore' ? <Tuner tuning={tuning} onPlayReference={playReference} /> : null}

        {tab === 'metronomo' ? (
          <MetronomePanel
            bpm={state.settings.metronomeBpm}
            onBpmChange={(bpm) => setState((previous) => updateSettings(previous, { metronomeBpm: bpm }))}
          />
        ) : null}

        {tab === 'progressi' ? (
          <ProgressPanel
            state={state}
            exercises={exercises}
            skillLabels={skillLabels}
            onReset={() => setState((previous) => resetProgress(previous))}
            onPractice={handlePractice}
          />
        ) : null}

        <footer className="footer">
          <p>
            {modules.length} moduli · {exercises.length} esercizi · {PROGRESSIONS.length} giri
            play-along · suono sintetizzato in locale, nessun campione scaricato.
          </p>
          <p>
            Strumento didattico, non sostituisce un insegnante: la postura e la tensione della mano
            vanno corrette dal vivo. Microfono e progressi restano su questo dispositivo.
          </p>
          {saveFailedRef.current ? (
            <p className="alert alert--inline">
              Salvataggio locale non disponibile: i progressi di questa sessione non verranno
              conservati.
            </p>
          ) : null}
        </footer>
      </main>

      <nav className="tabbar" aria-label="Sezioni (mobile)">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'tabbar__item is-active' : 'tabbar__item'}
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
          >
            <TabIcon name={item.id} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
