/**
 * Geometria del diagramma d'accordo.
 *
 * Unica fonte di verità condivisa tra il componente SVG e i test di
 * regressione: le righe della griglia sono i bordi dei tasti, quindi il
 * centro del tasto n è mezza riga sotto la linea n. Sbagliare questo
 * riferimento (off-by-one) mette i pallini sul tasto adiacente.
 */

export const GRID_LEFT = 26;
export const STRING_SPACE = 17;
export const GRID_TOP = 42;
export const FRET_SPACE = 24;
export const FRETS_SHOWN = 5;
export const STRING_COUNT = 6;

export interface Band {
  readonly top: number;
  readonly bottom: number;
}

/** Primo tasto mostrato: quello più grave premuto, 1 se l'accordo è tutto a vuoto. */
export function diagramBaseFret(frets: readonly number[]): number {
  const pressed = frets.filter((fret) => fret > 0);
  return pressed.length > 0 ? Math.min(...pressed) : 1;
}

/** Coordinata orizzontale della corda: indice 0 = 6ª corda (più grave). */
export function stringX(stringIndex: number): number {
  return GRID_LEFT + stringIndex * STRING_SPACE;
}

/** Linea superiore del tasto, cioè il bordo da cui parte la banda. */
export function fretTop(fret: number, baseFret: number): number {
  return GRID_TOP + (fret - baseFret) * FRET_SPACE;
}

/** Centro del tasto: mezza banda sotto la linea superiore. */
export function fretCenter(fret: number, baseFret: number): number {
  return fretTop(fret, baseFret) + FRET_SPACE / 2;
}

/** Banda del tasto in cui deve cadere il pallino. */
export function fretBand(fret: number, baseFret: number): Band {
  const top = fretTop(fret, baseFret);
  return { top, bottom: top + FRET_SPACE };
}

/** Spessore della corda: decrescente verso la 1ª (indice 5). */
export function stringThickness(stringIndex: number): number {
  return 0.9 + (STRING_COUNT - 1 - stringIndex) * 0.14;
}
