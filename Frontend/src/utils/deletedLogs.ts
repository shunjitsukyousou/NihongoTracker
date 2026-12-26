export interface DeleteGroup<T> {
  key: string;
  deletedAt: string;
  logs: T[];
}

/** The logs of one delete together, the newest delete first. */
export function groupDeletes<T extends { side: string; deletedAt: string }>(logs: T[]): DeleteGroup<T>[] {
  const groups = new Map<string, DeleteGroup<T>>();
  for (const log of logs) {
    const key = `${log.side} ${log.deletedAt}`;
    const group = groups.get(key);
    if (group) group.logs.push(log);
    else groups.set(key, { key, deletedAt: log.deletedAt, logs: [log] });
  }
  return [...groups.values()].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}
