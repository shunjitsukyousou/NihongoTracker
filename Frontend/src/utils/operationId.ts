/** The key of one save. The same key again gives the same record. */
export function newOperationId(): string {
  // A browser has `randomUUID` only on a secure page.
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16)).join('-')
  );
}
