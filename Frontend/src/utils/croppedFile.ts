/** Whether a picture has a pixel that shows what is behind it. `pixels` has 4 numbers for each one. */
export function hasTransparency(pixels: ArrayLike<number>) {
  for (let at = 3; at < pixels.length; at += 4) if (pixels[at] < 255) return true;
  return false;
}

/**
 * The cropped picture as a file. JPEG has no transparent pixels and makes them black, so a picture with
 * them becomes WebP. A browser that cannot write WebP gives PNG, so the type comes from its answer.
 */
export async function croppedFile(canvas: HTMLCanvasElement, name: string): Promise<File | null> {
  const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
  const type = pixels && hasTransparency(pixels) ? 'image/webp' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  if (!blob) return null;
  const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.replace('image/', '');
  return new File([blob], `${name.replace(/\.[^/.]+$/, '')}-cropped.${extension}`, { type: blob.type });
}
