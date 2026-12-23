import { downloadFile } from './downloadFile';

export async function shareStatsImage(
  blob: Blob,
  filename: string,
  title: string,
  text: string
) {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    await navigator.share({ files: [file], title, text });
    return 'shared';
  }
  downloadFile(blob, filename);
  return 'downloaded';
}
