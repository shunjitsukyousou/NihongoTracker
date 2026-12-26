/** Whether the owner added a title by hand. `Server/src/own_titles.rs` makes these IDs. */
export function isOwnTitle(contentId?: string): boolean {
  return Boolean(contentId?.startsWith('own-'));
}

/** Reads a length: null for an empty field, and undefined for a text that is no length. */
export function readLength(text: string): number | null | undefined {
  const digits = text.trim().replace(/[,\s]/g, '');
  if (!digits) return null;
  const length = Number(digits);
  return /^\d+$/.test(digits) && length > 0 && length <= 100_000_000 ? length : undefined;
}
