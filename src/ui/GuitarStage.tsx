import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ChordShape } from '../domain/chords';
import { STANDARD_TUNING, guitarStringNumber, type Tuning } from '../domain/fretboard';
import { midiToNoteName } from '../domain/pitch';
import {
  GUITAR_KEYS,
  isTextEntryTarget,
  shouldStrumOnSpace,
  stringIndexForCode,
  stringIndexForLabel,
} from './guitarKeyboard';

export interface GuitarStageProps {
  readonly tuning?: Tuning;
  readonly instrument?: 'acustica' | 'elettrica';
  readonly chord?: ChordShape | null;
  /** Cambiando valore la pennata automatica riparte. */
  readonly signal?: number;
  readonly onPlay?: () => void;
  readonly onPluck?: (midi: number, stringIndex: number) => void;
  readonly onStrum?: (midis: readonly number[]) => void;
}

const STRINGS = [0, 1, 2, 3, 4, 5] as const;

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 360;
const STRING_TOP = 150;
const STRING_GAP = 11;
const NUT_X = 830;
const SCALE_LENGTH = 650;
const BOARD_START = 404;
const BOARD_TOP = 132;
const BOARD_BOTTOM = 219;
const FRET_COUNT = 18;
const BRIDGE_X = 150;
/** Area sensibile: quasi tutta la chitarra, così nessun tocco cade a vuoto. */
const STRINGS_HIT_TOP = 30;
const STRINGS_HIT_HEIGHT = 300;
/** Passo del trascinamento su touch: una corda ogni ~26 px di dito, non 4. */
const TOUCH_DRAG_STEP = 26;
const SINGLE_MARKERS = [3, 5, 7, 9, 15, 17];
const STRING_COUNT = STRINGS.length;
const PEGS = [
  { x: 858, y: 101, edge: 116 },
  { x: 884, y: 95, edge: 110 },
  { x: 910, y: 89, edge: 105 },
  { x: 858, y: 259, edge: 244 },
  { x: 884, y: 265, edge: 250 },
  { x: 910, y: 271, edge: 255 },
] as const;

const BODY_PATH =
  'M520 116 C518 82 492 62 456 60 C424 58 394 72 378 94 C366 106 360 98 348 98 ' +
  'C332 98 326 86 310 70 C288 44 250 30 212 34 C152 40 94 86 78 138 ' +
  'C70 162 70 198 78 222 C94 274 152 320 212 326 C250 330 288 316 310 288 ' +
  'C326 274 332 262 348 262 C360 262 366 258 378 268 C394 288 424 302 456 300 ' +
  'C492 298 518 278 520 244 Z';
const PICK_PATH = 'M0-15C9-15 14-4 9 9C5 20-5 20-9 9C-14-4-9-15 0-15Z';

/** La 6ª corda (indice 0) è la più in basso nella vista frontale. */
function stringY(stringIndex: number): number {
  return STRING_TOP + (STRING_COUNT - 1 - stringIndex) * STRING_GAP;
}

/** Linea del tasto, calcolata dal capotasto con la scala reale (2^(−n/12)). */
function fretLineX(fret: number): number {
  return NUT_X - SCALE_LENGTH * (1 - Math.pow(2, -fret / 12));
}

/** Centro della banda del tasto: dove si posa il dito. */
function fretCenterX(fret: number): number {
  return NUT_X - SCALE_LENGTH * (1 - Math.pow(2, -(fret - 0.5) / 12));
}

function boardTopAt(x: number): number {
  const ratio = (x - BOARD_START) / (NUT_X - BOARD_START);
  return BOARD_TOP + ratio * 7;
}

function boardBottomAt(x: number): number {
  const ratio = (x - BOARD_START) / (NUT_X - BOARD_START);
  return BOARD_BOTTOM - ratio * 7;
}

interface Strike {
  readonly id: number;
  readonly string: number;
}

export function GuitarStage({
  tuning = STANDARD_TUNING,
  instrument = 'acustica',
  chord = null,
  signal = 0,
  onPlay,
  onPluck,
  onStrum,
}: GuitarStageProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `${baseId}-${name}`;
  const isElectric = instrument === 'elettrica';

  const [strike, setStrike] = useState<Strike | null>(null);
  const [motion, setMotion] = useState(0);
  const strikeId = useRef(0);
  const lastString = useRef<number | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const hoveredRef = useRef(false);
  const stringsLast = useRef<number | null>(null);
  const stringsStart = useRef<{ y: number; index: number } | null>(null);

  const pluck = useCallback(
    (stringIndex: number) => {
      strikeId.current += 1;
      setStrike({ id: strikeId.current, string: stringIndex });
      onPluck?.(tuning.strings[stringIndex], stringIndex);
    },
    [onPluck, tuning],
  );

  const strum = useCallback(() => {
    setMotion((value) => value + 1);
    onStrum?.(tuning.strings);
  }, [onStrum, tuning]);

  // Tastiera fisica: A–H suonano le corde per posizione fisica del tasto,
  // Spazio fa la pennata solo con la chitarra a fuoco o sotto il puntatore.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTextEntryTarget(event.target)) return;

      if (event.code === 'Space') {
        const stage = stageRef.current;
        const active = document.activeElement;
        const focusedOnStage = Boolean(stage && active && stage.contains(active));
        const focusedIsControl = Boolean(
          active &&
            active instanceof Element &&
            active.closest('button, a, input, select, textarea, [contenteditable="true"]'),
        );
        if (
          !shouldStrumOnSpace({ focusedOnStage, hovered: hoveredRef.current, focusedIsControl })
        ) {
          return;
        }
        event.preventDefault();
        strum();
        return;
      }

      const index = stringIndexForCode(event.code) ?? stringIndexForLabel(event.key);
      if (index === null) return;
      event.preventDefault();
      pluck(index);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pluck, strum]);

  const stringAt = (clientX: number): number => {
    const strip = stripRef.current;
    if (!strip) return 0;
    const rect = strip.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    return Math.max(0, Math.min(STRING_COUNT - 1, Math.floor(ratio * STRING_COUNT)));
  };

  const handleStripDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    lastString.current = null;
    const index = stringAt(event.clientX);
    lastString.current = index;
    pluck(index);
  };

  const handleStripMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const index = stringAt(event.clientX);
    if (index === lastString.current) return;
    lastString.current = index;
    pluck(index);
  };

  const handleStripUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    lastString.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  /** Corda più vicina al punto toccato sullo sfondo delle corde. */
  const stringAtClientY = (clientY: number, element: Element): number => {
    const rect = element.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const y = STRINGS_HIT_TOP + ratio * STRINGS_HIT_HEIGHT;
    let nearest = 0;
    for (const stringIndex of STRINGS) {
      if (Math.abs(stringY(stringIndex) - y) < Math.abs(stringY(nearest) - y)) {
        nearest = stringIndex;
      }
    }
    return nearest;
  };

  const handleStringsDown = (event: ReactPointerEvent<SVGRectElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const index = stringAtClientY(event.clientY, event.currentTarget);
    stringsStart.current = { y: event.clientY, index };
    stringsLast.current = index;
    pluck(index);
  };

  const handleStringsMove = (event: ReactPointerEvent<SVGRectElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const start = stringsStart.current;
    let index: number;
    if (start && event.pointerType === 'touch') {
      // Su touch il dito è grande: si conta il movimento in pixel, non in unità del
      // disegno, così ogni corda si raggiunge con ~26 px di trascinamento.
      const steps = Math.round((start.y - event.clientY) / TOUCH_DRAG_STEP);
      index = Math.max(0, Math.min(STRING_COUNT - 1, start.index + steps));
    } else {
      index = stringAtClientY(event.clientY, event.currentTarget);
    }
    if (index === stringsLast.current) return;
    stringsLast.current = index;
    pluck(index);
  };

  const handleStringsUp = (event: ReactPointerEvent<SVGRectElement>) => {
    stringsLast.current = null;
    stringsStart.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const pressed = chord
    ? chord.frets.flatMap((fret, stringIndex) =>
        fret > 0 && fret <= FRET_COUNT
          ? [{ fret, stringIndex, finger: chord.fingers?.[stringIndex] ?? 0 }]
          : [],
      )
    : [];

  const hand = (() => {
    if (pressed.length === 0) return null;
    const xs = pressed.map((entry) => fretCenterX(entry.fret));
    const ys = pressed.map((entry) => stringY(entry.stringIndex));
    const frets = pressed.map((entry) => entry.fret);
    return {
      cx: xs.reduce((sum, value) => sum + value, 0) / xs.length,
      cy: ys.reduce((sum, value) => sum + value, 0) / ys.length,
      rx: 32 + (Math.max(...frets) - Math.min(...frets)) * 10,
      ry: 58,
    };
  })();

  const ariaLabel = chord
    ? `Chitarra ${isElectric ? 'elettrica' : 'acustica'}: diteggiatura di ${chord.name}`
    : `Chitarra ${isElectric ? 'elettrica' : 'acustica'}, corde a vuoto, accordatura ${tuning.label}`;

  return (
    <section
      className="guitar-stage"
      aria-label={ariaLabel}
      ref={stageRef}
      tabIndex={0}
      onPointerEnter={(event) => {
        hoveredRef.current = event.pointerType !== 'touch';
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
      }}
    >
      <div className="guitar-stage__bar">
        <span className="guitar-stage__tag">{isElectric ? 'Elettrica' : 'Acustica'}</span>
        <strong className="guitar-stage__name">{chord ? chord.name : 'Corde a vuoto'}</strong>
        <span className="guitar-stage__live">
          <span className="guitar-stage__pulse" aria-hidden="true" />
          {chord ? 'dita sulla tastiera' : 'accorda e ascolta'}
        </span>
        {onPlay ? (
          <button type="button" className="button button--primary button--tiny" onClick={onPlay}>
            Ascolta ▶
          </button>
        ) : null}
      </div>

      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className="guitar-stage__svg"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={id('body')} x1="0" y1="0" x2="0.9" y2="1">
            {isElectric ? (
              <>
                <stop offset="0%" stopColor="#4b3a86" />
                <stop offset="38%" stopColor="#2c2158" />
                <stop offset="72%" stopColor="#1b1638" />
                <stop offset="100%" stopColor="#120e26" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#d1954a" />
                <stop offset="34%" stopColor="#ad7034" />
                <stop offset="70%" stopColor="#85501f" />
                <stop offset="100%" stopColor="#5d3517" />
              </>
            )}
          </linearGradient>

          <radialGradient id={id('body-light')} cx="34%" cy="24%" r="80%">
            <stop offset="0%" stopColor="rgba(255, 240, 205, 0.42)" />
            <stop offset="54%" stopColor="rgba(255, 220, 170, 0.07)" />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0.34)" />
          </radialGradient>

          <linearGradient id={id('board')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#432f23" />
            <stop offset="48%" stopColor="#2e1f16" />
            <stop offset="100%" stopColor="#1b100a" />
          </linearGradient>

          <linearGradient id={id('neck')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8a5f3a" />
            <stop offset="55%" stopColor="#5f3d22" />
            <stop offset="100%" stopColor="#3a2412" />
          </linearGradient>

          <linearGradient id={id('head')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#43315f" />
            <stop offset="100%" stopColor="#1a1228" />
          </linearGradient>

          <linearGradient id={id('string')} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8b85a6" />
            <stop offset="30%" stopColor="#ffffff" />
            <stop offset="62%" stopColor="#d5cfe8" />
            <stop offset="100%" stopColor="#8b85a6" />
          </linearGradient>

          <linearGradient id={id('dot')} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#f2ffd0" />
            <stop offset="45%" stopColor="#c6ff4f" />
            <stop offset="100%" stopColor="#6fae1f" />
          </linearGradient>

          <linearGradient id={id('pick')} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#e9ffb0" />
            <stop offset="55%" stopColor="#c6ff4f" />
            <stop offset="100%" stopColor="#58e0b8" />
          </linearGradient>

          <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8f8ba8" />
            <stop offset="45%" stopColor="#f6f3ff" />
            <stop offset="100%" stopColor="#7a7597" />
          </linearGradient>

          <radialGradient id={id('hole')} cx="46%" cy="38%" r="72%">
            <stop offset="0%" stopColor="#150c08" />
            <stop offset="72%" stopColor="#090503" />
            <stop offset="100%" stopColor="#26140a" />
          </radialGradient>

          <radialGradient id={id('hand')} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(198, 255, 79, 0.3)" />
            <stop offset="62%" stopColor="rgba(198, 255, 79, 0.1)" />
            <stop offset="100%" stopColor="rgba(198, 255, 79, 0)" />
          </radialGradient>

          <radialGradient id={id('floor')} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0, 0, 0, 0.52)" />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>

          <pattern id={id('grain')} width="46" height="42" patternUnits="userSpaceOnUse">
            <path
              d="M-6 10c12-7 22 7 40-1M-6 26c14 7 24-6 40 2M-6 38c11-4 20 5 38-2"
              fill="none"
              stroke="rgba(40, 18, 4, 0.2)"
              strokeWidth="1"
            />
            <path
              d="M-6 18c13 5 23-6 40 1"
              fill="none"
              stroke="rgba(255, 226, 178, 0.07)"
              strokeWidth="0.8"
            />
          </pattern>

          <clipPath id={id('body-clip')}>
            <path d={BODY_PATH} />
          </clipPath>
        </defs>

        <ellipse cx={430} cy={334} rx={390} ry={18} fill={`url(#${id('floor')})`} />

        <g className="guitar-stage__float">
          <path d={BODY_PATH} fill={`url(#${id('body')})`} />
          <g clipPath={`url(#${id('body-clip')})`}>
            <rect x={60} y={20} width={470} height={330} fill={`url(#${id('body-light')})`} />
            <rect x={60} y={20} width={470} height={330} fill={`url(#${id('grain')})`} opacity={0.9} />
          </g>
          <path
            d={BODY_PATH}
            fill="none"
            stroke={isElectric ? 'rgba(210, 200, 255, 0.34)' : 'rgba(255, 236, 198, 0.45)'}
            strokeWidth={2.4}
          />

          {isElectric ? (
            <ElectricHardware id={id} />
          ) : (
            <AcousticHardware id={id} />
          )}

          {/* Manico e tastiera con leggera svasatura verso il capotasto */}
          <rect x={396} y={114} width={442} height={123} rx={12} fill={`url(#${id('neck')})`} />
          <path
            d={`M${BOARD_START} ${BOARD_TOP} L${NUT_X} ${boardTopAt(NUT_X)} L${NUT_X} ${boardBottomAt(
              NUT_X,
            )} L${BOARD_START} ${BOARD_BOTTOM} Z`}
            fill={`url(#${id('board')})`}
            stroke="rgba(255, 234, 200, 0.16)"
            strokeWidth={1.2}
          />

          {SINGLE_MARKERS.map((fret) => (
            <circle
              key={`marker-${fret}`}
              cx={fretCenterX(fret)}
              cy={(BOARD_TOP + BOARD_BOTTOM) / 2}
              r={3.4}
              fill="rgba(246, 240, 255, 0.66)"
            />
          ))}
          <circle cx={fretCenterX(12)} cy={160} r={3.2} fill="rgba(246, 240, 255, 0.66)" />
          <circle cx={fretCenterX(12)} cy={191} r={3.2} fill="rgba(246, 240, 255, 0.66)" />

          {Array.from({ length: FRET_COUNT }, (_, index) => index + 1).map((fret) => {
            const x = fretLineX(fret);
            const top = boardTopAt(x) + 1;
            const bottom = boardBottomAt(x) - 1;
            return (
              <g key={`fret-${fret}`}>
                <line x1={x + 1} y1={top} x2={x + 1} y2={bottom} stroke="rgba(0, 0, 0, 0.4)" strokeWidth={2.4} />
                <line x1={x} y1={top} x2={x} y2={bottom} stroke={`url(#${id('metal')})`} strokeWidth={1.5} opacity={0.75} />
              </g>
            );
          })}

          <rect x={NUT_X - 4} y={boardTopAt(NUT_X)} width={8} height={boardBottomAt(NUT_X) - boardTopAt(NUT_X)} rx={2.4} fill="#f0e7d6" />

          {/* Paletta e meccaniche */}
          <path
            d="M834 121L926 102Q940 99 942 114L942 246Q940 261 926 258L834 239Z"
            fill={`url(#${id('head')})`}
            stroke="rgba(210, 200, 255, 0.26)"
            strokeWidth={1.4}
          />
          <rect x={846} y={166} width={58} height={28} rx={9} fill="rgba(8, 6, 18, 0.5)" stroke="rgba(220, 212, 245, 0.22)" strokeWidth={1} />
          {PEGS.map((peg, index) => (
            <g key={`peg-${index}`}>
              <line
                x1={peg.x - 12}
                y1={peg.edge}
                x2={peg.x}
                y2={peg.y}
                stroke="rgba(220, 214, 240, 0.45)"
                strokeWidth={1.5}
              />
              <circle cx={peg.x} cy={peg.y} r={4.4} fill={`url(#${id('metal')})`} />
            </g>
          ))}

          {/* Corde: ombra + metallo, ben visibili anche sul legno chiaro */}
          {STRINGS.map((stringIndex) => {
            const y = stringY(stringIndex);
            const thickness = 1 + (STRING_COUNT - 1 - stringIndex) * 0.3;
            return (
              <g key={`string-${stringIndex}`}>
                <line
                  x1={BRIDGE_X}
                  y1={y + 1.1}
                  x2={NUT_X}
                  y2={y + 1.1}
                  stroke="rgba(0, 0, 0, 0.4)"
                  strokeWidth={thickness + 1.2}
                  strokeLinecap="round"
                />
                <line
                  className="guitar-stage__string"
                  x1={BRIDGE_X}
                  y1={y}
                  x2={NUT_X}
                  y2={y}
                  stroke={`url(#${id('string')})`}
                  strokeWidth={thickness}
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {STRINGS.map((stringIndex) => (
            <circle
              key={`pin-${stringIndex}`}
              cx={BRIDGE_X}
              cy={stringY(stringIndex)}
              r={2.2}
              fill={isElectric ? '#e9e5f7' : '#f4e6cd'}
              opacity={0.9}
            />
          ))}

          {hand ? (
            <ellipse cx={hand.cx} cy={hand.cy} rx={hand.rx} ry={hand.ry} fill={`url(#${id('hand')})`} pointerEvents="none" />
          ) : null}

          {chord?.barre && chord.barre.fret <= FRET_COUNT ? (
            <rect
              x={fretCenterX(chord.barre.fret) - 6.5}
              y={Math.min(stringY(chord.barre.fromString), stringY(chord.barre.toString)) - 9}
              width={13}
              height={Math.abs(stringY(chord.barre.fromString) - stringY(chord.barre.toString)) + 18}
              rx={6.5}
              fill={`url(#${id('dot')})`}
              stroke="rgba(30, 50, 0, 0.45)"
              strokeWidth={1}
            />
          ) : null}

          {pressed.map(({ fret, stringIndex, finger }) => (
            <g key={`finger-${stringIndex}-${fret}`} className="guitar-stage__finger">
              <ellipse cx={fretCenterX(fret)} cy={stringY(stringIndex) + 1.4} rx={9.4} ry={8.2} fill="rgba(0, 0, 0, 0.4)" />
              <ellipse
                cx={fretCenterX(fret)}
                cy={stringY(stringIndex)}
                rx={8.6}
                ry={7.4}
                fill={`url(#${id('dot')})`}
                stroke="rgba(26, 42, 0, 0.5)"
                strokeWidth={0.9}
              />
              <ellipse cx={fretCenterX(fret) - 2.8} cy={stringY(stringIndex) - 2.8} rx={3.1} ry={2.1} fill="rgba(255, 255, 255, 0.55)" />
              {finger > 0 ? (
                <text x={fretCenterX(fret)} y={stringY(stringIndex) + 2.9} textAnchor="middle" className="guitar-stage__finger-number">
                  {finger}
                </text>
              ) : null}
            </g>
          ))}

          {/* Corda appena pizzicata */}
          {strike ? (
            <line
              key={`strike-${strike.id}`}
              className="guitar-stage__strike"
              x1={BRIDGE_X}
              y1={stringY(strike.string)}
              x2={NUT_X}
              y2={stringY(strike.string)}
              stroke="#c6ff4f"
              strokeWidth={3}
              strokeLinecap="round"
            />
          ) : null}

          {/* Corde disegnate: tap e trascinamento verticale come su una chitarra vera */}
          <rect
            className="guitar-stage__strings-hit"
            x={60}
            y={STRINGS_HIT_TOP}
            width={880}
            height={STRINGS_HIT_HEIGHT}
            fill="transparent"
            aria-hidden="true"
            onPointerDown={handleStringsDown}
            onPointerMove={handleStringsMove}
            onPointerUp={handleStringsUp}
            onPointerCancel={handleStringsUp}
          />

          {/* Pennata: il plettro resta visibile a riposo e attraversa le corde */}
          <g key={`motion-${signal + motion}`} className="guitar-stage__motion" aria-hidden="true">
            {STRINGS.map((stringIndex) => (
              <line
                key={`ring-${stringIndex}`}
                className="guitar-stage__ring"
                x1={BRIDGE_X}
                y1={stringY(stringIndex)}
                x2={NUT_X}
                y2={stringY(stringIndex)}
                stroke="#c6ff4f"
                strokeWidth={1.8}
                strokeLinecap="round"
                style={{ animationDelay: `${stringIndex * 40}ms` }}
              />
            ))}
            <g transform="translate(300 178) scale(1.15)">
              <g className="guitar-stage__pick-idle">
                <g className="guitar-stage__pick">
                  <path d={PICK_PATH} fill={`url(#${id('pick')})`} opacity={0.95} />
                  <path d={PICK_PATH} fill="none" stroke="rgba(255, 255, 255, 0.6)" strokeWidth={1} />
                </g>
              </g>
            </g>
          </g>
        </g>
      </svg>

      <div
        className="guitar-stage__keys"
        ref={stripRef}
        role="group"
        aria-label="Corde: tocca, trascina o usa i tasti A S D F G H"
        onPointerDown={handleStripDown}
        onPointerMove={handleStripMove}
        onPointerUp={handleStripUp}
        onPointerCancel={handleStripUp}
      >
        {GUITAR_KEYS.map(({ stringIndex, label }) => (
          <button
            key={`key-${stringIndex}`}
            type="button"
            className={strike?.string === stringIndex ? 'guitar-stage__key is-active' : 'guitar-stage__key'}
            onClick={(event) => {
              // Il tocco è già gestito dal contenitore; qui rispondono solo tastiera e AT.
              if (event.detail === 0) pluck(stringIndex);
            }}
            aria-label={`Suona la ${guitarStringNumber(stringIndex)}ª corda, ${midiToNoteName(tuning.strings[stringIndex])} (tasto ${label})`}
          >
            <span className="guitar-stage__key-note">{midiToNoteName(tuning.strings[stringIndex])}</span>
            <span className="guitar-stage__key-string">{guitarStringNumber(stringIndex)}ª</span>
          </button>
        ))}
      </div>

      <p className="guitar-stage__caption">
        Tocca o trascina sulle corde · tastiera: <strong>A–H</strong> e <strong>Spazio</strong>
      </p>
    </section>
  );
}

interface HardwareProps {
  readonly id: (name: string) => string;
}

function AcousticHardware({ id }: HardwareProps) {
  return (
    <>
      <circle cx={232} cy={180} r={52} fill="none" stroke="rgba(255, 228, 180, 0.14)" strokeWidth={1.2} />
      <circle cx={232} cy={180} r={46} fill="none" stroke="rgba(226, 173, 92, 0.55)" strokeWidth={3} />
      <circle cx={232} cy={180} r={40.5} fill="none" stroke="rgba(255, 236, 200, 0.4)" strokeWidth={1.4} />
      <circle cx={232} cy={180} r={38} fill="none" stroke="rgba(20, 10, 4, 0.75)" strokeWidth={4.5} />
      <circle className="guitar-stage__soundhole" cx={232} cy={180} r={35} fill={`url(#${id('hole')})`} />
      <path
        d="M258 212C284 226 300 244 300 272C280 282 252 272 236 250C226 236 238 220 258 212Z"
        fill="rgba(18, 10, 6, 0.5)"
        stroke="rgba(255, 233, 190, 0.22)"
        strokeWidth={1.4}
      />
      <rect x={118} y={162} width={62} height={36} rx={7} fill="#2a1a10" stroke="rgba(255, 230, 185, 0.3)" strokeWidth={1.2} />
      <rect x={124} y={168} width={50} height={24} rx={4} fill="#3a2415" />
      <line x1={134} y1={168} x2={134} y2={192} stroke="rgba(240, 230, 210, 0.5)" strokeWidth={1.6} />
    </>
  );
}

function ElectricHardware({ id }: HardwareProps) {
  return (
    <>
      <rect x={210} y={142} width={42} height={76} rx={9} fill="#12101c" stroke="rgba(210, 200, 255, 0.35)" strokeWidth={1.2} />
      <rect x={286} y={142} width={42} height={76} rx={9} fill="#12101c" stroke="rgba(210, 200, 255, 0.35)" strokeWidth={1.2} />
      {[151, 162, 173, 184, 195, 206].map((pole) => (
        <g key={`pole-${pole}`}>
          <circle cx={222} cy={pole} r={2.4} fill="#d9d4ee" />
          <circle cx={298} cy={pole} r={2.4} fill="#d9d4ee" />
        </g>
      ))}
      <rect x={118} y={162} width={56} height={36} rx={6} fill={`url(#${id('metal')})`} opacity={0.92} />
      {[
        { cx: 300, cy: 264 },
        { cx: 332, cy: 272 },
        { cx: 364, cy: 264 },
      ].map((knob) => (
        <g key={`knob-${knob.cx}`}>
          <circle cx={knob.cx} cy={knob.cy} r={10} fill="#221a38" stroke="rgba(210, 200, 255, 0.4)" strokeWidth={1.2} />
          <circle cx={knob.cx} cy={knob.cy} r={3} fill="#c6ff4f" opacity={0.75} />
        </g>
      ))}
      <circle cx={470} cy={250} r={7} fill="#0c0913" stroke="rgba(210, 200, 255, 0.45)" strokeWidth={1.6} />
    </>
  );
}
