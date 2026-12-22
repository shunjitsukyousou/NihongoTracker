import { SelectableLogRow } from '../../components/BulkLogEdit';
import type { TopicTree } from '../topicTree';
import type { StemLog } from '../types';
import type { StemSelection } from '../useStemSelection';
import { isWaitingId } from '../waitingLogs';
import StemLogCard from './StemLogCard';

/** A log with its selection. The computer does not know a waiting log, so that one has none. */
export default function SelectableStemLog({
  log,
  tree,
  selection: { selected, setSelected },
  isSelecting,
}: {
  log: StemLog;
  tree: TopicTree;
  selection: StemSelection;
  /** The user also selects other logs of the list. */
  isSelecting?: boolean;
}) {
  const card = <StemLogCard log={log} tree={tree} />;
  if (isWaitingId(log._id)) return card;
  return (
    <SelectableLogRow
      ids={[log._id]}
      selectedIds={selected}
      setSelectedIds={setSelected}
      isSelecting={isSelecting}
    >
      {card}
    </SelectableLogRow>
  );
}
