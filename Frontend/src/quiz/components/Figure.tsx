import { useMemo } from 'react';
import { drawFigure, type Shape, type Spot } from '../figures';

const HEAD = 9;
const pathOf = (points: Spot[]) => points.map(([x, y], place) => `${place ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
const LOOKS = {
  curve: { strokeWidth: 2.5 },
  axis: { strokeWidth: 1.5 },
  thin: { strokeWidth: 1.5, opacity: 0.8 },
  guide: { strokeWidth: 1, strokeDasharray: '4 4', opacity: 0.6 },
};

function Mark({ shape }: { shape: Shape }) {
  if (shape.kind === 'text') {
    return (
      <text x={shape.at[0]} y={shape.at[1]} textAnchor={shape.anchor} fill="currentColor" fontSize={shape.isName ? 17 : 14} fontStyle={shape.isName ? 'italic' : undefined}>
        {shape.text}
      </text>
    );
  }
  const color = shape.isAccent ? 'text-primary' : undefined;
  if (shape.kind === 'dot') return <circle cx={shape.at[0]} cy={shape.at[1]} r={shape.size} fill="currentColor" className={color} />;
  if (shape.kind === 'line') return <path d={pathOf(shape.points)} fill="none" stroke="currentColor" strokeLinejoin="round" className={color} {...LOOKS[shape.look]} />;
  const [[x, y], [toX, toY]] = [shape.from, shape.to];
  const long = Math.hypot(toX - x, toY - y);
  const [dx, dy] = [(toX - x) / long, (toY - y) / long];
  const [backX, backY] = [toX - dx * HEAD, toY - dy * HEAD];
  return (
    <g className={color}>
      <path d={pathOf([shape.from, [backX, backY]])} stroke="currentColor" strokeWidth={shape.isAccent ? 2.5 : 1.5} />
      <path d={`${pathOf([shape.to, [backX - dy * 4, backY + dx * 4], [backX + dy * 4, backY - dx * 4]])}Z`} fill="currentColor" />
    </g>
  );
}

/** The picture of a generated problem. Its text for a screen reader does not say the answer. */
export default function Figure({ spec, isSmall }: { spec: string; isSmall: boolean }) {
  const drawing = useMemo(() => drawFigure(spec), [spec]);
  if (!drawing) return null;
  return (
    <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} role="img" aria-label="Picture of the problem" className={isSmall ? 'h-40 max-w-full' : 'h-56 max-w-full'}>
      {drawing.shapes.map((shape, index) => <Mark key={index} shape={shape} />)}
    </svg>
  );
}
