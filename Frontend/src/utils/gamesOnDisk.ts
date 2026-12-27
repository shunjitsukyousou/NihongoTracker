import type { IDisk, IProgram, IProgramOnDisk } from '../api/programsApi';

export type DiskFilter = 'all' | 'installed' | 'finished' | 'missing';
export type DiskOrder = 'launched' | 'size';

export const DISK_FILTERS: { value: DiskFilter; label: string }[] = [
  { value: 'all', label: 'All programs' },
  { value: 'installed', label: 'On this computer' },
  { value: 'finished', label: 'Finished and on this computer' },
  { value: 'missing', label: 'Not found' },
];

const MB = 1024 * 1024;

/** The space as Windows shows it, such as "1.5 GB". */
export function sizeText(bytes: number): string {
  const gigabytes = bytes / MB / 1024;
  if (gigabytes >= 100) return `${Math.round(gigabytes)} GB`;
  if (gigabytes >= 1) return `${gigabytes.toFixed(1)} GB`;
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

export const STATE_LABELS: Partial<Record<IProgramOnDisk['state'], string>> = {
  missing: 'Not found',
  away: 'Drive not connected',
};

const passes: Record<DiskFilter, (item: IProgramOnDisk | undefined) => boolean> = {
  all: () => true,
  installed: (item) => item?.state === 'installed',
  finished: (item) => item?.state === 'installed' && item.isFinished,
  missing: (item) => item?.state === 'missing' || item?.state === 'away',
};

/** The programs of a filter with what the disk has of them. The server gives the last launched ones first. */
export function programsOnDisk(programs: IProgram[], disk: IDisk | undefined, filter: DiskFilter, order: DiskOrder) {
  const items = new Map(disk?.programs.map((item) => [item._id, item]));
  const rows = programs
    .map((program) => ({ program, item: items.get(program._id) }))
    .filter(({ item }) => passes[filter](item));
  return order === 'size' ? rows.sort((a, b) => (b.item?.bytes ?? -1) - (a.item?.bytes ?? -1)) : rows;
}
