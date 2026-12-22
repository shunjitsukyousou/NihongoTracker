/** The videos that stay in the list after a try: the ones that failed, and the ones that the user did not select. */
export function remainingRows<T>(rows: T[], tried: T[], failed: T[]): T[] {
  return rows.filter((row) => failed.includes(row) || !tried.includes(row));
}
