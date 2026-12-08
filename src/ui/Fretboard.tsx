import { useId } from 'react';
import { midiToLabel, midiToNoteName } from '../domain/pitch';
import { guitarStringNumber, type FretPosition, type Tuning } from '../domain/fretboard';

export interface FretboardProps {
  readonly tuning: Tuning;
  readonly fretCount?: number;
  readonly highlighted?: readonly FretPosition[];
  readonly detectedMidi?: number | null;
  readonly showNoteNames?: boolean;
  readonly onNote?: (midi: number, position: FretPosition) => void;
}

const NUT_X = 84;
const FRET_WIDTH = 58;
const STRING_GAP = 30;
const TOP = 44;
const BOTTOM = 34;

const SINGLE_INLAYS = [3, 5, 7, 9, 15];
const STRINGS = [0, 1, 2, 3, 4, 5] as const;

export function Fretboard({
  tuning,
  fretCount = 12,
  highlighted = [],
  detectedMidi = null,
  showNoteNames = true,
  onNote,
}: FretboardProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const woodId = `${baseId}-wood`;
  const grainId = `${baseId}-grain`;
  const stringId = `${baseId}-string`;
  const fretId = `${baseId}-fret`;
  const nutId = `${baseId}-nut`;
  const pearlId = `${baseId}-pearl`;
  const glowId = `${baseId}-glow`;
  const vignetteId = `${baseId}-vignette`;

  const height = TOP + STRING_GAP * 5 + BOTTOM;
  const width = NUT_X + FRET_WIDTH * fretCount + 30;
  const boardTop = TOP - 16;
  const boardHeight = STRING_GAP * 5 + 32;
  const stringY = (stringIndex: number) => TOP + (5 - stringIndex) * STRING_GAP;
  const fretX = (fret: number) => NUT_X + (fret - 0.5) * FRET_WIDTH;
  const highlightedKeys = new Set(highlighted.map((pos) => `${pos.string}-${pos.fret}`));

  return (
    <div className="fretboard">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Tastiera, accordatura ${tuning.label}, ${fretCount} tasti`}
        className="fretboard__svg"
      >
        <defs>
          <linearGradient id={woodId} x1="0" y1="0" x2="0.15" y2="1">
            <stop offset="0%" stopColor="#5b3a20" />
            <stop offset="42%" stopColor="#3d2613" />
            <stop offset="100%" stopColor="#241407" />
          </linearGradient>
          <pattern id={grainId} width="30" height="34" patternUnits="userSpaceOnUse">
            <path
              d="M-4 8c10-5 18 5 34-1M-4 22c12 6 20-4 34 2M-4 32c9-3 17 4 32-2"
              stroke="rgba(0,0,0,0.22)"
              strokeWidth="0.8"
              fill="none"
            />
            <path
              d="M-4 14c11 4 19-5 34 1"
              stroke="rgba(255,224,186,0.05)"
              strokeWidth="0.7"
              fill="none"
            />
          </pattern>
          <linearGradient id={stringId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6f6250" />
            <stop offset="34%" stopColor="#f4ecd9" />
            <stop offset="62%" stopColor="#cbbfa8" />
            <stop offset="100%" stopColor="#6a5e4c" />
          </linearGradient>
          <linearGradient id={fretId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5d5347" />
            <stop offset="45%" stopColor="#ded4c2" />
            <stop offset="100%" stopColor="#6b6152" />
          </linearGradient>
          <linearGradient id={nutId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#bda887" />
            <stop offset="40%" stopColor="#f6ecd7" />
            <stop offset="100%" stopColor="#c4ae8c" />
          </linearGradient>
          <radialGradient id={pearlId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="65%" stopColor="#e2cfae" />
            <stop offset="100%" stopColor="#bda27c" />
          </radialGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(198, 255, 79, 0.6)" />
            <stop offset="70%" stopColor="rgba(198, 255, 79, 0.18)" />
            <stop offset="100%" stopColor="rgba(198, 255, 79, 0)" />
          </radialGradient>
          <radialGradient id={vignetteId} cx="50%" cy="46%" r="78%">
            <stop offset="55%" stopColor="rgba(0, 0, 0, 0)" />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0.42)" />
          </radialGradient>
        </defs>

        {/* Ombra e tavola in legno */}
        <rect
          x={NUT_X + 4}
          y={boardTop + 6}
          width={FRET_WIDTH * fretCount}
          height={boardHeight}
          rx={10}
          fill="rgba(0,0,0,0.5)"
        />
        <rect
          x={NUT_X}
          y={boardTop}
          width={FRET_WIDTH * fretCount}
          height={boardHeight}
          rx={10}
          fill={`url(#${woodId})`}
        />
        <rect
          x={NUT_X}
          y={boardTop}
          width={FRET_WIDTH * fretCount}
          height={boardHeight}
          rx={10}
          fill={`url(#${grainId})`}
        />
        <rect
          x={NUT_X}
          y={boardTop}
          width={FRET_WIDTH * fretCount}
          height={boardHeight}
          rx={10}
          fill="none"
          stroke="rgba(255, 232, 200, 0.16)"
          strokeWidth={1}
        />
        <rect
          x={NUT_X}
          y={boardTop}
          width={FRET_WIDTH * fretCount}
          height={boardHeight}
          rx={10}
          fill={`url(#${vignetteId})`}
          pointerEvents="none"
        />

        {/* Inlay in madreperla */}
        {SINGLE_INLAYS.map((fret) =>
          fret <= fretCount ? (
            <ellipse
              key={`inlay-${fret}`}
              cx={fretX(fret)}
              cy={boardTop + boardHeight / 2}
              rx={5.5}
              ry={6.8}
              fill={`url(#${pearlId})`}
              opacity={0.82}
            />
          ) : null,
        )}
        {fretCount >= 12 ? (
          <>
            <ellipse cx={fretX(12)} cy={TOP + STRING_GAP * 1.45} rx={4.6} ry={5.6} fill={`url(#${pearlId})`} opacity={0.82} />
            <ellipse cx={fretX(12)} cy={TOP + STRING_GAP * 3.55} rx={4.6} ry={5.6} fill={`url(#${pearlId})`} opacity={0.82} />
          </>
        ) : null}

        {/* Tasti */}
        {Array.from({ length: fretCount }, (_, index) => index + 1).map((fret) => (
          <g key={`fret-${fret}`}>
            <rect
              x={NUT_X + fret * FRET_WIDTH + 1.2}
              y={boardTop}
              width={2.4}
              height={boardHeight}
              fill="rgba(0, 0, 0, 0.32)"
            />
            <rect
              x={NUT_X + fret * FRET_WIDTH - 1.4}
              y={boardTop}
              width={2.8}
              height={boardHeight}
              fill={`url(#${fretId})`}
              opacity={0.92}
            />
            <text
              x={fretX(fret)}
              y={TOP - 26}
              textAnchor="middle"
              className="fretboard__fret-number"
            >
              {fret}
            </text>
          </g>
        ))}

        {/* Capotasto */}
        <rect
          x={NUT_X - 6}
          y={boardTop}
          width={7}
          height={boardHeight}
          rx={3}
          fill={`url(#${nutId})`}
          stroke="rgba(60, 40, 22, 0.5)"
          strokeWidth={0.8}
        />

        {/* Corde */}
        {STRINGS.map((stringIndex) => {
          const thickness = 1.5 + (5 - stringIndex) * 0.5;
          return (
            <g key={`string-${stringIndex}`}>
              <rect
                x={NUT_X}
                y={stringY(stringIndex) - thickness / 2 + 1.8}
                width={FRET_WIDTH * fretCount}
                height={thickness}
                rx={thickness / 2}
                fill="rgba(0, 0, 0, 0.34)"
              />
              <rect
                x={NUT_X}
                y={stringY(stringIndex) - thickness / 2}
                width={FRET_WIDTH * fretCount}
                height={thickness}
                rx={thickness / 2}
                fill={`url(#${stringId})`}
              />
            </g>
          );
        })}

        {/* Etichette delle corde */}
        {STRINGS.map((stringIndex) => (
          <text
            key={`label-${stringIndex}`}
            x={NUT_X - 46}
            y={stringY(stringIndex) + 4}
            textAnchor="end"
            className="fretboard__string-label"
          >
            {midiToNoteName(tuning.strings[stringIndex])}
            <tspan className="fretboard__string-number">
              {guitarStringNumber(stringIndex)}ª
            </tspan>
          </text>
        ))}

        {/* Zone suonabili / note evidenziate */}
        {STRINGS.flatMap((stringIndex) =>
          Array.from({ length: fretCount + 1 }, (_, fret) => {
            const midi = tuning.strings[stringIndex] + fret;
            const isHighlighted = highlightedKeys.has(`${stringIndex}-${fret}`);
            const isDetected = detectedMidi === midi;
            const pressed = isHighlighted || isDetected;
            const cx = fret === 0 ? NUT_X - 22 : fretX(fret);
            const cy = stringY(stringIndex);

            return (
              <g
                key={`pos-${stringIndex}-${fret}`}
                className={onNote ? 'fretboard__spot fretboard__spot--clickable' : 'fretboard__spot'}
                onClick={onNote ? () => onNote(midi, { string: stringIndex, fret }) : undefined}
                role={onNote ? 'button' : undefined}
                tabIndex={onNote ? 0 : undefined}
                aria-label={
                  onNote
                    ? `Suona ${midiToLabel(midi)} sulla ${guitarStringNumber(stringIndex)}ª corda`
                    : undefined
                }
                onKeyDown={
                  onNote
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onNote(midi, { string: stringIndex, fret });
                        }
                      }
                    : undefined
                }
              >
                {pressed ? (
                  <>
                    <circle cx={cx} cy={cy} r={fret === 0 ? 18 : 21} fill={`url(#${glowId})`} />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={fret === 0 ? 11 : 13.5}
                      fill={isDetected ? 'var(--detected)' : 'var(--accent)'}
                      stroke="rgba(22, 13, 5, 0.6)"
                      strokeWidth={1.4}
                    />
                    <ellipse
                      cx={cx - 3}
                      cy={cy - 4}
                      rx={4.5}
                      ry={3}
                      fill="rgba(255, 255, 255, 0.35)"
                    />
                    <text x={cx} y={cy + 4} textAnchor="middle" className="fretboard__note">
                      {midiToNoteName(midi)}
                    </text>
                  </>
                ) : (
                  <circle cx={cx} cy={cy} r={fret === 0 ? 11 : 15} fill="transparent" />
                )}
                {showNoteNames &&
                !pressed &&
                fret > 0 &&
                (fret === 3 || fret === 5 || fret === 7 || fret === 12) ? (
                  <text x={cx} y={cy - 9.5} textAnchor="middle" className="fretboard__hint">
                    {midiToNoteName(midi)}
                  </text>
                ) : null}
                <rect
                  x={fret === 0 ? NUT_X - 34 : NUT_X + (fret - 1) * FRET_WIDTH}
                  y={cy - STRING_GAP / 2}
                  width={fret === 0 ? 34 : FRET_WIDTH}
                  height={STRING_GAP}
                  fill="transparent"
                />
              </g>
            );
          }),
        )}
      </svg>
      <p className="fretboard__scroll-hint">Scorri per raggiungere i tasti più alti</p>
    </div>
  );
}
