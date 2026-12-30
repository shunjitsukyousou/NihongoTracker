import { describe, expect, it } from 'vitest';
import { drawFigure, figureMark, splitFigures, type Shape } from './figures';
import { GENERATED_DECKS, isGenerator, makeProblem } from './generators';

type Text = Extract<Shape, { kind: 'text' }>;
const isText = (shape: Shape): shape is Text => shape.kind === 'text';

/** The place of a text on the picture, with the usual width of a letter. */
function boxOf({ at: [x, y], text, anchor, isName }: Text) {
  const size = isName ? 17 : 14;
  const wide = text.length * size * 0.5;
  const left = anchor === 'middle' ? x - wide / 2 : anchor === 'end' ? x - wide : x;
  return { left, right: left + wide, top: y - size * 0.7, bottom: y };
}

describe('the pictures of the problems', () => {
  it('takes a picture out of its question', () => {
    const mark = figureMark('plot', 't/s', 'x/m', '0,0;2,4');
    expect(splitFigures(`${mark}求速度`)).toEqual({ text: '求速度', figures: ['plot t/s x/m 0,0;2,4'] });
    expect(splitFigures('求 [a, b]')).toEqual({ text: '求 [a, b]', figures: [] });
  });

  it('keeps a mark that it cannot draw as a text', () => {
    for (const spec of ['plot', 'plot t/s x/m a,b', 'photo of a cat', 'wave x/m y/cm 0 a 1', 'gas V p 1']) {
      expect(drawFigure(spec), spec).toBeNull();
      expect(splitFigures(`[figure:${spec}]`).figures, spec).toEqual([]);
    }
  });

  it('puts no text on another one, or outside of the picture', () => {
    const wrong = new Set<string>();
    let count = 0;
    for (const id of GENERATED_DECKS.map((deck) => deck._id).filter(isGenerator)) {
      for (let run = 0; run < 60; run += 1) {
        const [spec] = splitFigures(makeProblem(id)!.question).figures;
        if (!spec) break;
        count += 1;
        const { width, height, shapes } = drawFigure(spec)!;
        const boxes = shapes.filter(isText).map((shape) => ({ ...boxOf(shape), text: shape.text }));
        for (const [place, box] of boxes.entries()) {
          if (box.left < 0 || box.right > width || box.top < 0 || box.bottom > height) wrong.add(`${spec}: ${box.text} is outside`);
          const hit = boxes.slice(place + 1).find((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom);
          if (hit) wrong.add(`${spec}: ${box.text} on ${hit.text}`);
        }
      }
    }
    expect(count).toBeGreaterThan(2000);
    expect([...wrong].slice(0, 25)).toEqual([]);
  });
});
