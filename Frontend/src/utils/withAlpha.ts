/** Give a CSS color of a chart another opacity. */
export function withAlpha(hexColor: string, alpha: number) {
  const normalized = hexColor.replace('#', '');

  if (hexColor.startsWith('rgba(')) {
    return hexColor.replace(/,\s*[\d.]+\)$/, `, ${alpha})`);
  }

  if (hexColor.startsWith('rgb(')) {
    return hexColor.replace(/^rgb\(/, 'rgba(').replace(')', `, ${alpha})`);
  }

  if (hexColor.startsWith('hsla(')) {
    return hexColor.replace(/,\s*[\d.]+\)$/, `, ${alpha})`);
  }

  if (hexColor.startsWith('hsl(')) {
    return hexColor.replace(/^hsl\(/, 'hsla(').replace(')', `, ${alpha})`);
  }

  if (hexColor.startsWith('oklch(')) {
    if (hexColor.includes('/')) {
      return hexColor.replace(/\/\s*[\d.]+\)$/, `/ ${alpha})`);
    }
    return hexColor.replace(')', ` / ${alpha})`);
  }

  if (normalized.length !== 6) {
    return hexColor;
  }

  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
