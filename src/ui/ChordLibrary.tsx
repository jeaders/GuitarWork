import { useMemo, useState } from 'react';
import {
  QUALITY_LABEL,
  filterShapes,
  powerChord,
  shapeToMidis,
  type ChordShape,
  type InstrumentTag,
} from '../domain/chords';
import { midiToLabel } from '../domain/pitch';
import { ChordDiagram } from './ChordDiagram';
import { GuitarStage } from './GuitarStage';

export interface ChordLibraryProps {
  readonly onPlayMidis: (midis: readonly number[]) => void;
}

const DIFFICULTY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Base',
  2: 'Intermedio',
  3: 'Avanzato',
};

export function ChordLibrary({ onPlayMidis }: ChordLibraryProps) {
  const [instrument, setInstrument] = useState<InstrumentTag | 'tutte'>('tutte');
  const [difficulty, setDifficulty] = useState<1 | 2 | 3 | 'tutte'>('tutte');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('em');
  const [powerRoot, setPowerRoot] = useState<0 | 1>(0);
  const [powerFret, setPowerFret] = useState(3);
  const [pulse, setPulse] = useState(0);

  const shapes = useMemo(
    () => filterShapes({ instrument, difficulty, search }),
    [instrument, difficulty, search],
  );
  const selected: ChordShape | null = shapes.find((shape) => shape.id === selectedId) ?? shapes[0] ?? null;
  const movable = useMemo(() => powerChord(powerRoot, powerFret), [powerRoot, powerFret]);

  const play = (midis: readonly number[]) => {
    setPulse((value) => value + 1);
    onPlayMidis(midis);
  };

  return (
    <section className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Libreria</p>
          <h2>Accordi</h2>
          <p className="page__lede">
            Diteggiature per acustica ed elettrica, con note reali calcolate dall’accordatura. Clicca
            un accordo per ascoltarlo o per studiarne la forma.
          </p>
        </div>
      </header>

      <GuitarStage
        instrument={
          selected?.tags.includes('elettrica') && !selected.tags.includes('acustica')
            ? 'elettrica'
            : 'acustica'
        }
        chord={selected ?? null}
        signal={pulse}
        onPlay={selected ? () => play(shapeToMidis(selected)) : undefined}
        onPluck={(midi) => onPlayMidis([midi])}
        onStrum={(midis) => onPlayMidis(midis)}
      />

      <div className="toolbar">
        <label className="field">
          <span>Cerca</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Em, C, F…"
          />
        </label>
        <div className="segmented" role="group" aria-label="Strumento">
          {(['tutte', 'acustica', 'elettrica'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={instrument === value ? 'segmented__item is-active' : 'segmented__item'}
              onClick={() => setInstrument(value)}
            >
              {value === 'tutte' ? 'Tutte' : value === 'acustica' ? 'Acustica' : 'Elettrica'}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Difficoltà">
          {(['tutte', 1, 2, 3] as const).map((value) => (
            <button
              key={String(value)}
              type="button"
              className={difficulty === value ? 'segmented__item is-active' : 'segmented__item'}
              onClick={() => setDifficulty(value)}
            >
              {value === 'tutte' ? 'Tutte' : DIFFICULTY_LABEL[value]}
            </button>
          ))}
        </div>
      </div>

      <div className="chords-layout">
        <div className="chord-grid">
          {shapes.map((shape) => (
            <button
              key={shape.id}
              type="button"
              className={selected?.id === shape.id ? 'chord-card is-active' : 'chord-card'}
              onClick={() => setSelectedId(shape.id)}
              onDoubleClick={() => play(shapeToMidis(shape))}
            >
              <ChordDiagram chord={shape} />
              <span className="chord-card__meta">
                {DIFFICULTY_LABEL[shape.difficulty]} · {QUALITY_LABEL[shape.quality]}
              </span>
            </button>
          ))}
          {shapes.length === 0 ? (
            <p className="empty">Nessun accordo corrisponde ai filtri scelti.</p>
          ) : null}
        </div>

        <aside className="panel chord-detail">
          {selected ? (
            <>
              <div className="chord-detail__head">
                <div>
                  <p className="eyebrow">{QUALITY_LABEL[selected.quality]}</p>
                  <h3>{selected.name}</h3>
                </div>
                <span className={`badge badge--${selected.difficulty}`}>
                  {DIFFICULTY_LABEL[selected.difficulty]}
                </span>
              </div>

              <ChordDiagram chord={selected} label={false} />

              <ul className="note-list" aria-label="Note dell’accordo">
                {shapeToMidis(selected).map((midi) => (
                  <li key={midi}>{midiToLabel(midi)}</li>
                ))}
              </ul>

              <p className="tip">{selected.tip}</p>

              <div className="button-row">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => play(shapeToMidis(selected))}
                >
                  Ascolta pennata ↓
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => play([...shapeToMidis(selected)].reverse())}
                >
                  Ascolta ↑
                </button>
              </div>

              <p className="fineprint">
                Suoni reali sintetizzati con modello a corda pizzicata: nessun campione registrato,
                nessuna libreria esterna.
              </p>
            </>
          ) : (
            <p className="empty">Seleziona un accordo.</p>
          )}
        </aside>
      </div>

      <section className="panel power-lab">
        <div>
          <p className="eyebrow">Laboratorio elettrica</p>
          <h3>Costruttore di power chord</h3>
          <p className="muted">
            Scegli corda e tasto: la forma si sposta e il nome cambia. È così che si impara a
            orientarsi sul manico senza memorizzare 12 diagrammi.
          </p>
        </div>
        <div className="power-lab__controls">
          <div className="segmented" role="group" aria-label="Corda della tonica">
            {([0, 1] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={powerRoot === value ? 'segmented__item is-active' : 'segmented__item'}
                onClick={() => setPowerRoot(value)}
              >
                {value === 0 ? '6ª corda' : '5ª corda'}
              </button>
            ))}
          </div>
          <label className="field field--range">
            <span>Tasto {powerFret}</span>
            <input
              type="range"
              min={0}
              max={12}
              value={powerFret}
              onChange={(event) => setPowerFret(Number(event.target.value))}
            />
          </label>
          <div className="power-lab__result">
            <ChordDiagram chord={movable} />
            <div>
              <h4>{movable.name}</h4>
              <p className="muted">{movable.tip}</p>
              <button
                type="button"
                className="button button--primary"
                onClick={() => play(shapeToMidis(movable))}
              >
                Ascolta
              </button>
            </div>
          </div>
        </div>
      </section>
    </section>
  );
}
