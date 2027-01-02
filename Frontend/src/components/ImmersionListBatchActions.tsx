import { useEffect } from 'react';
import { ListPlus, Trash2 } from 'lucide-react';
import { useTitleBatch } from '../hooks/useTitleBatch';
import { useTitleSelection } from '../store/titleSelection';
import type { IMediaDocument } from '../types';
import Button from './ui/Button';
import CompareLink from './title/CompareLink';
import StatusRow from './title/StatusRow';

interface BatchActionsProps {
  selectedMedia: IMediaDocument[];
  hiddenCount: number;
  onSelectShown: () => void;
  onDone: () => void;
}

export default function ImmersionListBatchActions({
  selectedMedia,
  hiddenCount,
  onSelectShown,
  onDone,
}: BatchActionsProps) {
  const { batch, isDisabled: disabled, dialogs, askForList, askToRemove } = useTitleBatch(selectedMedia);
  const setHasOwnBar = useTitleSelection((state) => state.setHasOwnBar);

  useEffect(() => {
    setHasOwnBar(true);
    return () => setHasOwnBar(false);
  }, [setHasOwnBar]);

  return (
    <>
      <div
        role="region"
        aria-label="Selected titles"
        className="surface-raised sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 p-3 md:bottom-4"
      >
        <p className="text-sm font-semibold" aria-live="polite">
          {`${selectedMedia.length} selected`}
          {hiddenCount > 0 && (
            <span className="ml-2 font-normal text-base-content/70">{`${hiddenCount} hidden by filters`}</span>
          )}
        </p>
        <div className="w-56">
          <StatusRow
            isForMany
            heading="Set status"
            status={null}
            isBusy={batch.isPending}
            onChoose={(status) => selectedMedia.length > 0 && batch.mutate({ kind: 'status', status })}
          />
        </div>
        <Button appearance="outline" size="sm" disabled={batch.isPending} onClick={onSelectShown}>
          Select all shown
        </Button>
        <Button appearance="outline" size="sm" disabled={disabled} onClick={askForList}>
          <ListPlus className="w-4 h-4" />
          Add to list
        </Button>
        <CompareLink titles={selectedMedia} />
        <Button variant="error" appearance="outline" size="sm" disabled={disabled} onClick={askToRemove}>
          <Trash2 className="w-4 h-4" />
          Remove
        </Button>
        <Button variant="primary" size="sm" className="ml-auto" disabled={batch.isPending} onClick={onDone}>
          Done
        </Button>
      </div>
      {dialogs}
    </>
  );
}
