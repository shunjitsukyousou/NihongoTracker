export interface FieldChange {
  label: string;
  now: string;
  backup: string;
}

export type Field<T> = [label: string, read: (record: T) => string | number | null | undefined | false];

/** The fields that two versions of a record show with other texts. */
export function fieldChanges<T>(now: T, backup: T, fields: Field<T>[]): FieldChange[] {
  const text = (record: T, read: Field<T>[1]) => String(read(record) || '') || 'None';
  return fields
    .map(([label, read]) => ({ label, now: text(now, read), backup: text(backup, read) }))
    .filter((change) => change.now !== change.backup);
}
