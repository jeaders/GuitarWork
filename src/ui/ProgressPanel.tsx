import { useMemo } from 'react';
import { isDue, dueRecords, weakestRecords, type MasteryRecord } from '../domain/learner';
import type { Exercise } from '../domain/curriculum';
import { levelProgress, type ProgressState } from '../domain/storage';

export interface ProgressPanelProps {
  readonly state: ProgressState;
  readonly exercises: readonly Exercise[];
  readonly skillLabels?: Readonly<Record<string, string>>;
  readonly onReset: () => void;
  readonly onPractice: (exerciseId: string) => void;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
  });
}

function renderMasteryRow(
  id: string,
  title: string,
  record: MasteryRecord | undefined,
  now: number,
) {
  return (
    <tr key={id} className={record && isDue(record, now) ? 'is-due' : undefined}>
      <td>{title}</td>
      <td>{record ? `${record.bestScore}` : '—'}</td>
      <td>{record ? `${record.lastScore}` : '—'}</td>
      <td>{record ? record.attempts : 0}</td>
      <td>
        {record
          ? isDue(record, now)
            ? 'Oggi'
            : `${formatDate(record.dueAt)} · ${record.intervalDays}g`
          : 'Mai provato'}
      </td>
    </tr>
  );
}

export function ProgressPanel({
  state,
  exercises,
  skillLabels = {},
  onReset,
  onPractice,
}: ProgressPanelProps) {
  const now = Date.now();
  const level = levelProgress(state.xp);
  const records = useMemo(() => Object.values(state.mastery), [state.mastery]);
  const due = dueRecords(records, now, 3);
  const weakest = weakestRecords(records, 3);

  const extraSkills = useMemo(() => {
    const known = new Set(exercises.map((exercise) => exercise.id));
    return Object.entries(state.mastery)
      .filter(([id]) => !known.has(id))
      .map(([id, record]) => ({ id, title: skillLabels[id] ?? id, record }));
  }, [state.mastery, exercises, skillLabels]);

  const suggestion = useMemo(() => {
    const ids = [...due, ...weakest].map((record) => record.skillId);
    for (const id of ids) {
      const exercise = exercises.find((item) => item.id === id);
      if (exercise) return exercise;
    }
    return exercises[0];
  }, [due, weakest, exercises]);

  const totalAttempts = state.sessions.length;
  const average =
    totalAttempts === 0
      ? 0
      : Math.round(
          state.sessions.reduce((sum, session) => sum + session.score, 0) / totalAttempts,
        );

  return (
    <section className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Diario</p>
          <h2>Progressi</h2>
          <p className="page__lede">
            Ogni sessione aggiorna il modello di ripetizione dilazionata: l’app ti dice cosa
            ripassare oggi, non solo quanto hai suonato. Tutto resta in questo browser.
          </p>
        </div>
      </header>

      <div className="stats">
        <div className="panel stat">
          <span className="stat__label">Livello</span>
          <span className="stat__value">{level.level}</span>
          <div className="progressbar" role="progressbar" aria-valuenow={level.pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${level.pct}%` }} />
          </div>
          <span className="fineprint">
            {level.nextThreshold === null
              ? `${state.xp} XP · livello massimo`
              : `${state.xp} XP · prossimo livello a ${level.nextThreshold}`}
          </span>
        </div>

        <div className="panel stat">
          <span className="stat__label">Serie</span>
          <span className="stat__value">
            {state.streakDays}
            <small> {state.streakDays === 1 ? 'giorno' : 'giorni'}</small>
          </span>
          <span className="fineprint">Pratica almeno una sessione al giorno per continuare la serie.</span>
        </div>

        <div className="panel stat">
          <span className="stat__label">Sessioni</span>
          <span className="stat__value">{totalAttempts}</span>
          <span className="fineprint">Punteggio medio: {average}/100</span>
        </div>
      </div>

      <div className="panel suggestion">
        <div>
          <p className="eyebrow">Prossimo passo</p>
          <h3>{suggestion ? suggestion.title : 'Inizia dal primo esercizio'}</h3>
          <p className="muted">
            {due.length > 0
              ? 'Hai esercizi scaduti: la revisione ha priorità sull’esercizio nuovo.'
              : weakest.length > 0
                ? 'Nessuna scadenza: conviene consolidare l’abilità più fragile.'
                : 'Nessun dato ancora: una sessione con microfono attivo crea il tuo piano.'}
          </p>
        </div>
        {suggestion ? (
          <button
            type="button"
            className="button button--primary"
            onClick={() => onPractice(suggestion.id)}
          >
            Vai all’esercizio
          </button>
        ) : null}
      </div>

      <div className="panel">
        <h3>Competenze</h3>
        <table className="mastery-table">
          <thead>
            <tr>
              <th scope="col">Esercizio</th>
              <th scope="col">Migliore</th>
              <th scope="col">Ultimo</th>
              <th scope="col">Tentativi</th>
              <th scope="col">Prossima revisione</th>
            </tr>
          </thead>
          <tbody>
            {exercises.map((exercise) =>
              renderMasteryRow(exercise.id, exercise.title, state.mastery[exercise.id], now),
            )}
            {extraSkills.map((skill) =>
              renderMasteryRow(skill.id, skill.title, skill.record, now),
            )}
          </tbody>
        </table>
      </div>

      {state.sessions.length > 0 ? (
        <div className="panel">
          <h3>Ultime sessioni</h3>
          <ul className="session-list">
            {state.sessions.slice(0, 8).map((session, index) => {
              const exercise = exercises.find((item) => item.id === session.exerciseId);
              return (
                <li key={`${session.atMs}-${index}`}>
                  <span>
                    {exercise?.title ?? skillLabels[session.exerciseId] ?? session.exerciseId}
                  </span>
                  <span className="muted">
                    {session.bpm} BPM · {new Date(session.atMs).toLocaleDateString('it-IT')}
                  </span>
                  <span className="session-list__score">{session.score}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="panel danger-zone">
        <div>
          <h3>Azzera i progressi</h3>
          <p className="fineprint">
            Cancella XP, competenze e storico salvati in questo browser. Le preferenze restano.
          </p>
        </div>
        <button
          type="button"
          className="button button--danger"
          onClick={() => {
            if (window.confirm('Azzerare tutti i progressi salvati in questo browser?')) onReset();
          }}
        >
          Azzera
        </button>
      </div>
    </section>
  );
}
