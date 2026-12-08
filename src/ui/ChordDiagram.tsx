import { useId } from 'react';
import type { ChordShape } from '../domain/chords';
import {
  FRET_SPACE,
  FRETS_SHOWN,
  GRID_LEFT,
  GRID_TOP,
  STRING_SPACE,
  diagramBaseFret,
  fretCenter,
  fretTop,
  stringThickness,
  stringX,
} from './chordDiagramGeometry';

export interface ChordDiagramProps {
  readonly chord: ChordShape;
  readonly showFingers?: boolean;
  readonly label?: boolean;
}

const STRINGS = [0, 1, 2, 3, 4, 5] as const;
const DOT_RADIUS = 7.8;

export function ChordDiagram({ chord, showFingers = true, label = true }: ChordDiagramProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const dotId = `${baseId}-dot`;
  const nutId = `${baseId}-nut`;
  const stringId = `${baseId}-string`;
  const panelId = `${baseId}-panel`;
  const baseFret = diagramBaseFret(chord.frets);
  const width = GRID_LEFT * 2 + STRING_SPACE * 5;
  const height = GRID_TOP + FRET_SPACE * FRETS_SHOWN + 34;
  const gridWidth = STRING_SPACE * 5;
  const gridHeight = FRET_SPACE * FRETS_SHOWN;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="chord-diagram"
      role="img"
      aria-label={`Diagramma dell'accordo ${chord.name}`}
    >
      <defs>
        <radialGradient id={dotId} cx="34%" cy="26%" r="80%">
          <stop offset="0%" stopColor="#f2ffd0" />
          <stop offset="48%" stopColor="#c6ff4f" />
          <stop offset="100%" stopColor="#6fae1f" />
        </radialGradient>
        <linearGradient id={nutId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#ece8f8" />
          <stop offset="100%" stopColor="#b7b0cf" />
        </linearGradient>
        <linearGradient id={stringId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7b7594" />
          <stop offset="42%" stopColor="#fdfbff" />
          <stop offset="68%" stopColor="#c9c3dd" />
          <stop offset="100%" stopColor="#6d6788" />
        </linearGradient>
        <linearGradient id={panelId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(220, 214, 255, 0.08)" />
          <stop offset="100%" stopColor="rgba(220, 214, 255, 0.015)" />
        </linearGradient>
      </defs>

      {label ? (
        <text x={width / 2} y={21} textAnchor="middle" className="chord-diagram__title">
          {chord.name}
        </text>
      ) : null}

      {/* Tavola del diagramma: stacca la griglia dal fondo della scheda */}
      <rect
        x={GRID_LEFT - 13}
        y={GRID_TOP - 7}
        width={gridWidth + 26}
        height={gridHeight + 13}
        rx={11}
        fill={`url(#${panelId})`}
        stroke="rgba(220, 214, 255, 0.12)"
        strokeWidth={1}
      />

      {/* Corde: spessore decrescente dalla 6ª alla 1ª */}
      {STRINGS.map((stringIndex) => {
        const thickness = stringThickness(stringIndex);
        return (
          <rect
            key={`string-${stringIndex}`}
            className="chord-diagram__string"
            data-string={stringIndex}
            x={stringX(stringIndex) - thickness / 2}
            y={GRID_TOP}
            width={thickness}
            height={gridHeight}
            rx={thickness / 2}
            fill={`url(#${stringId})`}
            opacity={0.9}
          />
        );
      })}

      {/* Tasti: ogni linea è il bordo superiore del tasto, non il suo centro */}
      {Array.from({ length: FRETS_SHOWN + 1 }, (_, fretOffset) => fretOffset).map((fretOffset) => (
        <line
          key={`fret-${fretOffset}`}
          x1={GRID_LEFT - 2}
          y1={GRID_TOP + fretOffset * FRET_SPACE}
          x2={GRID_LEFT + gridWidth + 2}
          y2={GRID_TOP + fretOffset * FRET_SPACE}
          stroke={
            fretOffset === 0
              ? 'rgba(236, 232, 255, 0.34)'
              : 'rgba(236, 232, 255, 0.16)'
          }
          strokeWidth={1}
          strokeLinecap="round"
        />
      ))}

      {/* Capotasto o numero del primo tasto mostrato */}
      {baseFret === 1 ? (
        <rect
          className="chord-diagram__nut"
          x={GRID_LEFT - 3}
          y={GRID_TOP - 5.5}
          width={gridWidth + 6}
          height={5.5}
          rx={2.75}
          fill={`url(#${nutId})`}
        />
      ) : (
        <text
          x={GRID_LEFT - 10}
          y={fretCenter(baseFret, baseFret) + 3.4}
          textAnchor="end"
          className="chord-diagram__base"
          data-base={baseFret}
        >
          {baseFret}ª
        </text>
      )}

      {/* Barré: una barra unica che copre le corde premute dall'indice */}
      {chord.barre ? (
        <g>
          <rect
            x={stringX(chord.barre.fromString) - 7}
            y={fretCenter(chord.barre.fret, baseFret) - 6.6}
            width={stringX(chord.barre.toString) - stringX(chord.barre.fromString) + 14}
            height={13.2}
            rx={6.6}
            fill="rgba(0, 0, 0, 0.4)"
          />
          <rect
            className="chord-diagram__barre"
            data-fret={chord.barre.fret}
            x={stringX(chord.barre.fromString) - 7}
            y={fretCenter(chord.barre.fret, baseFret) - 7.4}
            width={stringX(chord.barre.toString) - stringX(chord.barre.fromString) + 14}
            height={14.8}
            rx={7.4}
            fill={`url(#${dotId})`}
            stroke="rgba(255, 255, 255, 0.4)"
            strokeWidth={0.9}
          />
          <rect
            x={stringX(chord.barre.fromString) - 2}
            y={fretCenter(chord.barre.fret, baseFret) - 5.1}
            width={stringX(chord.barre.toString) - stringX(chord.barre.fromString) + 4}
            height={2.4}
            rx={1.2}
            fill="rgba(255, 255, 255, 0.3)"
          />
        </g>
      ) : null}

      {chord.frets.map((fret, stringIndex) => {
        const x = stringX(stringIndex);
        if (fret < 0) {
          return (
            <g key={`mute-${stringIndex}`} stroke="var(--muted)" strokeWidth={1.4} strokeLinecap="round">
              <line x1={x - 3.4} y1={GRID_TOP - 20} x2={x + 3.4} y2={GRID_TOP - 13} />
              <line x1={x - 3.4} y1={GRID_TOP - 13} x2={x + 3.4} y2={GRID_TOP - 20} />
            </g>
          );
        }
        if (fret === 0) {
          return (
            <circle
              key={`open-${stringIndex}`}
              cx={x}
              cy={GRID_TOP - 16.5}
              r={4.3}
              fill="rgba(255, 238, 216, 0.06)"
              stroke="var(--chord-open)"
              strokeWidth={1.5}
            />
          );
        }
        const finger = chord.fingers?.[stringIndex] ?? 0;
        const cy = fretCenter(fret, baseFret);
        return (
          <g key={`dot-${stringIndex}`}>
            <circle cx={x} cy={cy + 1.4} r={DOT_RADIUS + 1.1} fill="rgba(0, 0, 0, 0.42)" />
            <circle
              className="chord-diagram__dot"
              data-string={stringIndex}
              data-fret={fret}
              cx={x}
              cy={cy}
              r={DOT_RADIUS}
              fill={`url(#${dotId})`}
              stroke="rgba(24, 40, 0, 0.55)"
              strokeWidth={0.9}
            />
            <ellipse
              cx={x - 2.3}
              cy={cy - 3.1}
              rx={2.7}
              ry={1.8}
              fill="rgba(255, 255, 255, 0.5)"
            />
            {showFingers && finger > 0 ? (
              <text x={x} y={cy + 3.1} textAnchor="middle" className="chord-diagram__finger">
                {finger}
              </text>
            ) : null}
          </g>
        );
      })}

      {/* Bordo inferiore della tavola: chiude la griglia senza toccare le etichette */}
      <line
        x1={GRID_LEFT - 2}
        y1={GRID_TOP + gridHeight}
        x2={GRID_LEFT + gridWidth + 2}
        y2={GRID_TOP + gridHeight}
        stroke="rgba(236, 232, 255, 0.3)"
        strokeWidth={1}
        strokeLinecap="round"
      />
    </svg>
  );
}
