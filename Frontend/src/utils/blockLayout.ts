/** A block of a page that the user can move and hide. */
export interface BlockLayout<Id extends string = string> {
  id: Id;
  visible: boolean;
}

export interface BlockMeta<Id extends string = string> {
  id: Id;
  label: string;
  /** Set only when the label does not explain what the block shows. */
  description?: string;
}

export const defaultLayout = <Id extends string>(blocks: BlockMeta<Id>[]): BlockLayout<Id>[] =>
  blocks.map(({ id }) => ({ id, visible: true }));

/**
 * Joins a saved layout with the blocks of this version. Blocks that no longer exist go away, and new
 * ones come at the end, so an old layout keeps working.
 */
export function resolveLayout<Id extends string>(blocks: BlockMeta<Id>[], saved?: BlockLayout<Id>[] | null): BlockLayout<Id>[] {
  const known = new Set(blocks.map(({ id }) => id));
  const found = new Map<Id, BlockLayout<Id>>();
  for (const item of saved ?? []) {
    if (item && known.has(item.id) && !found.has(item.id)) found.set(item.id, { id: item.id, visible: item.visible !== false });
  }
  return [...found.values(), ...defaultLayout(blocks).filter(({ id }) => !found.has(id))];
}
