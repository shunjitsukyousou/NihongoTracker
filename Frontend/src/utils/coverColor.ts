export type Rgb = [red: number, green: number, blue: number];

const DARK: Rgb = [17, 17, 17];
const LIGHT: Rgb = [255, 255, 255];

/** The relative luminance of WCAG 2. */
function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast ratio of WCAG 2, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export function toCss([red, green, blue]: Rgb): string {
  return `rgb(${red} ${green} ${blue})`;
}

/** The text color that is easier to read on a color. */
export function textOn(color: Rgb): Rgb {
  return contrast(color, LIGHT) >= contrast(color, DARK) ? LIGHT : DARK;
}
