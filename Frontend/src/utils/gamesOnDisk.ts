const MB = 1024 * 1024;

/** The space as Windows shows it, such as "1.5 GB". */
export function sizeText(bytes: number): string {
  const gigabytes = bytes / MB / 1024;
  if (gigabytes >= 100) return `${Math.round(gigabytes)} GB`;
  if (gigabytes >= 1) return `${gigabytes.toFixed(1)} GB`;
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}
