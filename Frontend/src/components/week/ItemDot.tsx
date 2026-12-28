import type { PlannedItem } from '../../api/studyApi';
import { STEM_PART } from '../../utils/weekSplit';
import PartDot from './PartDot';

/** The color of what an item counts. Nothing shows for an item that counts all languages. */
export default function ItemDot({ item }: { item: PlannedItem }) {
  const id = item.stem ? STEM_PART : (item.language ?? item.media?.originalLanguage);
  return id ? <PartDot id={id} /> : null;
}
