import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** The empty border that a camera needs, in modules. */
const BORDER = 4;

/** Draws a QR code. It is black on white in each theme, because some cameras do not read other colors. */
export default function QrCode({ text, label, className }: { text: string; label: string; className: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const count = code.getModuleCount();
    const numbers = Array.from({ length: count }, (_, index) => index);
    const squares = numbers.flatMap((row) =>
      numbers.filter((column) => code.isDark(row, column)).map((column) => `M${column + BORDER} ${row + BORDER}h1v1h-1z`),
    );
    return { size: count + 2 * BORDER, path: squares.join('') };
  }, [text]);
  return (
    <svg role="img" aria-label={label} className={className} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
