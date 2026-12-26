/** The part after # does not go to the server, so the code is in no log of it. */
const IN_HASH = /^#code=(\d{6})$/;

/** The address in the picture that a phone scans. */
export const pairingAddress = (address: string, code: string) => `http://${address}/#code=${code}`;

export const codeInHash = (hash: string) => IN_HASH.exec(hash)?.[1] ?? null;

/** A phone that is connected already does not use the code, and a later form must not send it. */
const MAX_AGE = 60_000;

let scanned: { code: string; at: number } | null = null;

/**
 * Keeps the code of a scanned address and removes it from the address, so it does not stay in the
 * history. Call it before the router reads the address.
 */
export function readScannedCode() {
  const code = codeInHash(window.location.hash);
  if (!code) return;
  scanned = { code, at: Date.now() };
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
}

/** Gives the scanned code once, because it works only once. */
export function takeScannedCode(): string | null {
  const last = scanned;
  scanned = null;
  return last && Date.now() - last.at < MAX_AGE ? last.code : null;
}
