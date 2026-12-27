import { getCardImageFn } from '../api/trackerApi';

export const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Replace each image in the export copy with a same-origin object URL from the card image proxy.
 * The PNG export cannot read cross-origin images without CORS headers.
 */
export async function inlineExportImages(node: HTMLElement) {
  const objectUrls: string[] = [];
  await Promise.all(
    [...node.querySelectorAll('img')].map(async (img) => {
      const source = img.getAttribute('src');
      if (!source || source.startsWith('data:') || source.startsWith('blob:'))
        return;
      // A lazy image outside the window does not load.
      img.loading = 'eager';
      try {
        const url = URL.createObjectURL(await getCardImageFn(source));
        objectUrls.push(url);
        img.src = url;
      } catch {
        img.src = TRANSPARENT_PIXEL;
      }
      await img.decode().catch(() => undefined);
    })
  );
  return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
}
