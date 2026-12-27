import type { PhotoKind } from './types';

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
