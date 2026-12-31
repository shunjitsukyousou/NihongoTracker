import { SelectableLogRow } from '../../components/BulkLogEdit';
import type { TopicTree } from '../topicTree';
import type { StemLog } from '../types';
import type { StemSelection } from '../useStemSelection';
import StemLogCard from './StemLogCard';

/** A log with its selection. */
export default function SelectableStemLog({
  log,
  tree,
  isRow,
  selection: { selected, setSelected },
}: {
  log: StemLog;
  tree: TopicTree;
  isRow?: boolean;
  selection: StemSelection;
}) {
  return (
    <SelectableLogRow
      ids={[log._id]}
      selectedIds={selected}
      setSelectedIds={setSelected}
    >
      <StemLogCard log={log} tree={tree} isRow={isRow} />
    </SelectableLogRow>
  );
}
