import type { PhotoKind } from './types';

/** Enough to read a page of a book. A larger photo only makes the backups and the sync slow. */
const MAX_PIXELS = 3_000_000;
const MAX_SIDE = 6000;
const QUALITY = 0.85;

/** The size of a photo after the change. A long photo of a page stays readable, because the limit is the area. */
export function photoSize(width: number, height: number, maxPixels = MAX_PIXELS) {
  const scale = Math.min(1, Math.sqrt(maxPixels / (width * height)), MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Makes a photo smaller before the upload. The new file is upright, and it does not have the place and
 * the camera that a phone writes into its photos.
 */
export async function shrinkPhoto(file: Blob, maxPixels = MAX_PIXELS): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error('The app cannot read this photo. Save it as JPEG or PNG first.');
  const canvas = document.createElement('canvas');
  Object.assign(canvas, photoSize(image.width, image.height, maxPixels));
  const context = canvas.getContext('2d');
  if (context) {
    // JPEG has no transparent pixels, and black ones hide the text of a drawing.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('The app could not prepare this photo. Please try again.');
  return blob;
}

/** A photo of the log form. Its exercise can be new, so it goes to the server after the log. */
export interface NewPhoto {
  /** The key of the upload, so a repeated one adds nothing. */
  key: string;
  kind: PhotoKind;
  file: Blob;
  /** The address of the file in this page. */
  preview: string;
}

export const PHOTO_LABELS: Record<PhotoKind, string> = {
  problem: 'Photo of the problem',
  work: 'Photo of your work',
};
