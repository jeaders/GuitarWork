/**
 * Regressione geometrica del diagramma d'accordo.
 *
 * I valori attesi sono scritti a mano (42 = bordo superiore della griglia,
 * 24 = altezza del tasto, 17 = distanza tra le corde, 26 = margine sinistro):
 * il test non riusa i helper del componente, così un off-by-one — pallino
 * sulla linea del tasto invece che dentro la banda — lo fa fallire.
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CHORD_SHAPES, powerChord, type ChordShape } from '../domain/chords';
import { ChordDiagram } from './ChordDiagram';

const GRID_TOP_SPEC = 42;
const FRET_SPACE_SPEC = 24;
const GRID_LEFT_SPEC = 26;
const STRING_SPACE_SPEC = 17;

interface Dot {
  readonly stringIndex: number;
  readonly fret: number;
  readonly cx: number;
  readonly cy: number;
}

function render(chord: ChordShape): string {
  return renderToStaticMarkup(createElement(ChordDiagram, { chord }));
}

function elements(markup: string, tag: string): string[] {
  return markup.match(new RegExp(`<${tag}\\b[^>]*>`, 'g')) ?? [];
}

function attr(tag: string, name: string): string {
  const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  if (!match) throw new Error(`Attributo ${name} assente: ${tag}`);
  return match[1];
}

function optionalAttr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function withClass(markup: string, tag: string, className: string): string[] {
  return elements(markup, tag).filter((element) => optionalAttr(element, 'class') === className);
}

function dots(markup: string): Dot[] {
  return withClass(markup, 'circle', 'chord-diagram__dot').map((element) => ({
    stringIndex: Number(attr(element, 'data-string')),
    fret: Number(attr(element, 'data-fret')),
    cx: Number(attr(element, 'cx')),
    cy: Number(attr(element, 'cy')),
  }));
}

/** Primo tasto mostrato secondo la specifica, calcolato dai dati del voicing. */
function expectedBaseFret(chord: ChordShape): number {
  const pressed = chord.frets.filter((fret) => fret > 0);
  return pressed.length > 0 ? Math.min(...pressed) : 1;
}

function bandCenter(fret: number, baseFret: number): number {
  return GRID_TOP_SPEC + (fret - baseFret) * FRET_SPACE_SPEC + FRET_SPACE_SPEC / 2;
}

const CHORDS: readonly ChordShape[] = [
  ...CHORD_SHAPES,
  ...Array.from({ length: 13 }, (_, fret) => powerChord(0, fret)),
  ...Array.from({ length: 13 }, (_, fret) => powerChord(1, fret)),
];

describe('ChordDiagram: geometria', () => {
  it('mette ogni pallino nel centro della banda del proprio tasto', () => {
    for (const chord of CHORDS) {
      const base = expectedBaseFret(chord);
      const rendered = dots(render(chord));
      const pressed = chord.frets.flatMap((fret, stringIndex) =>
        fret > 0 ? [{ fret, stringIndex }] : [],
      );

      expect(rendered, chord.id).toHaveLength(pressed.length);
      expect(rendered.map((dot) => `${dot.stringIndex}-${dot.fret}`)).toEqual(
        pressed.map((position) => `${position.stringIndex}-${position.fret}`),
      );

      for (const dot of rendered) {
        const label = `${chord.id} corda ${dot.stringIndex} tasto ${dot.fret}`;
        expect(dot.cx, label).toBeCloseTo(GRID_LEFT_SPEC + dot.stringIndex * STRING_SPACE_SPEC, 5);
        expect(dot.cy, label).toBeCloseTo(bandCenter(dot.fret, base), 5);
      }
    }
  });

  it('tiene i pallini dentro la banda tasto−tastoBase, mai sulla linea', () => {
    for (const chord of CHORDS) {
      const base = expectedBaseFret(chord);
      for (const dot of dots(render(chord))) {
        const top = GRID_TOP_SPEC + (dot.fret - base) * FRET_SPACE_SPEC;
        const bottom = top + FRET_SPACE_SPEC;
        const label = `${chord.id} corda ${dot.stringIndex} tasto ${dot.fret}`;
        expect(dot.cy, label).toBeGreaterThan(top + 1);
        expect(dot.cy, label).toBeLessThan(bottom - 1);
      }
    }
  });

  it('disegna il barré sulla banda del tasto giusto', () => {
    const barred = CHORD_SHAPES.filter((chord) => chord.barre);

    expect(barred.map((chord) => chord.id)).toEqual(['f', 'bm', 'bb']);

    for (const chord of barred) {
      const barre = chord.barre;
      expect(barre, chord.id).toBeDefined();
      if (!barre) continue;

      const element = withClass(render(chord), 'rect', 'chord-diagram__barre')[0];
      expect(element, chord.id).toBeDefined();

      const base = expectedBaseFret(chord);
      const top = Number(attr(element, 'y'));
      const height = Number(attr(element, 'height'));
      const left = Number(attr(element, 'x'));
      const width = Number(attr(element, 'width'));

      expect(Number(attr(element, 'data-fret')), chord.id).toBe(barre.fret);
      expect(top + height / 2, chord.id).toBeCloseTo(bandCenter(barre.fret, base), 5);
      expect(left, chord.id).toBeLessThanOrEqual(GRID_LEFT_SPEC + barre.fromString * STRING_SPACE_SPEC);
      expect(left + width, chord.id).toBeGreaterThanOrEqual(
        GRID_LEFT_SPEC + barre.toString * STRING_SPACE_SPEC,
      );
    }
  });

  it('usa il capotasto solo quando il primo tasto mostrato è l’1', () => {
    for (const chord of CHORDS) {
      const base = expectedBaseFret(chord);
      const markup = render(chord);
      const nut = withClass(markup, 'rect', 'chord-diagram__nut');
      const baseLabels = withClass(markup, 'text', 'chord-diagram__base');

      expect(nut, chord.id).toHaveLength(base === 1 ? 1 : 0);
      if (base === 1) {
        expect(baseLabels, chord.id).toHaveLength(0);
      } else {
        expect(baseLabels, chord.id).toHaveLength(1);
        expect(Number(attr(baseLabels[0], 'data-base')), chord.id).toBe(base);
      }
    }
  });

  it('assottiglia le corde verso la 1ª', () => {
    for (const chord of CHORDS) {
      const strings = withClass(render(chord), 'rect', 'chord-diagram__string');
      expect(strings).toHaveLength(6);

      const widths = strings.map((element) => ({
        stringIndex: Number(attr(element, 'data-string')),
        width: Number(attr(element, 'width')),
      }));

      expect(widths.map((entry) => entry.stringIndex)).toEqual([0, 1, 2, 3, 4, 5]);
      for (let index = 1; index < widths.length; index += 1) {
        expect(widths[index - 1].width, `${chord.id} corda ${index}`).toBeGreaterThan(
          widths[index].width,
        );
      }
      expect(widths[0].width).toBeGreaterThan(widths[5].width);
      expect(widths.every((entry) => entry.width > 0)).toBe(true);
    }
  });

  it('non disegna pallini per corde mute o a vuoto, ma tiene i segni fuori dalle bande', () => {
    for (const chord of CHORDS) {
      const markup = render(chord);
      const pressed = chord.frets.filter((fret) => fret > 0).length;
      const open = chord.frets.filter((fret) => fret === 0).length;
      const muted = chord.frets.filter((fret) => fret < 0).length;

      expect(dots(markup), chord.id).toHaveLength(pressed);

      // Cerchi sopra la griglia = corde a vuoto; nessuno di loro è un pallino.
      const markers = elements(markup, 'circle').filter(
        (element) => Number(optionalAttr(element, 'cy')) < GRID_TOP_SPEC,
      );
      expect(markers, chord.id).toHaveLength(open);

      const mutedGroups = markup.match(/stroke="var\(--muted\)"/g) ?? [];
      expect(mutedGroups, chord.id).toHaveLength(muted);
    }
  });
});
