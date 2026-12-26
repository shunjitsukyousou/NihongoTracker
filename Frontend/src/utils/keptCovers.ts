/** The address of the copy on the computer, or null for a picture that has none. */
export function keptCoverOf(address: string): string | null {
  return address.startsWith('https://') && !address.startsWith(`${window.location.origin}/`)
    ? `/api/media/utils/kept-cover?url=${encodeURIComponent(address)}`
    : null;
}

/**
 * Shows the kept copy when a cover does not load, for each picture of the app. The component gets the error
 * only when the copy fails too, so its own placeholder still works.
 */
export function installKeptCovers() {
  window.addEventListener(
    'error',
    (event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      const kept = keptCoverOf(image.src);
      if (!kept) return;
      event.stopImmediatePropagation();
      image.src = kept;
    },
    true,
  );
}
