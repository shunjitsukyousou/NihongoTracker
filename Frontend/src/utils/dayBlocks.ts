import type { DayItem } from '../api/studyApi';

const MINUTE = 60_000;

export interface DayBlock {
  item: DayItem;
  /** Minutes after the start of the day. */
  start: number;
  end: number;
  /** The column of the block, and the number of columns beside each other. */
  lane: number;
  lanes: number;
}

export interface DayPlan {
  blocks: DayBlock[];
  /** The hours that show, from the first block to the last one. They count from the start of the day. */
  hours: { first: number; last: number };
  /** The items without a start and an end. */
  others: DayItem[];
}

/**
 * Places the items of a day. Blocks at the same time get columns of their own. A block shows with at
 * least `shortest` minutes, because a short one is too small to read.
 */
export function planDay(items: DayItem[], from: string, to: string, shortest: number): DayPlan {
  const start = Date.parse(from);
  const length = (Date.parse(to) - start) / MINUTE;
  const minutesOf = (moment: string) => Math.min(length, Math.max(0, (Date.parse(moment) - start) / MINUTE));
  const others: DayItem[] = [];
  const blocks: DayBlock[] = [];
  for (const item of items) {
    if (item.startedAt && item.endedAt)
      blocks.push({ item, start: minutesOf(item.startedAt), end: minutesOf(item.endedAt), lane: 0, lanes: 1 });
    else others.push(item);
  }
  blocks.sort((a, b) => a.start - b.start || b.end - a.end);

  let group: DayBlock[] = [];
  /** The end of the last block of each column. */
  let ends: number[] = [];
  const close = () => {
    for (const block of group) block.lanes = ends.length;
    [group, ends] = [[], []];
  };
  for (const block of blocks) {
    if (ends.every((end) => end <= block.start)) close();
    const free = ends.findIndex((end) => end <= block.start);
    block.lane = free < 0 ? ends.length : free;
    ends[block.lane] = Math.max(block.end, block.start + shortest);
    group.push(block);
  }
  close();

  const lastEnd = Math.max(0, ...blocks.map((block) => Math.max(block.end, block.start + shortest)));
  return {
    blocks,
    hours: { first: Math.floor((blocks[0]?.start ?? 0) / 60), last: Math.ceil(lastEnd / 60) },
    others,
  };
}
