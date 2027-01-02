import { useState } from 'react';
import { ListPlus, Trash2 } from 'lucide-react';
import { useTitleBatch } from '../hooks/useTitleBatch';
import type { IMediaDocument } from '../types';
import type { MediaStatus } from '../utils/immersionList';
import Button from './ui/Button';
import DropdownSelect from './ui/DropdownSelect';
import Field from './ui/Field';
import CompareLink from './title/CompareLink';

interface BatchActionsProps {
  selectedMedia: IMediaDocument[];
  hiddenCount: number;
  statusOptions: { value: MediaStatus; label: string }[];
}

export default function ImmersionListBatchActions({
  selectedMedia,
  hiddenCount,
  statusOptions,
}: BatchActionsProps) {
  const [status, setStatus] = useState<MediaStatus>('in_progress');
  const { batch, isDisabled: disabled, dialogs, askForList, askToRemove } = useTitleBatch(selectedMedia);

  return (
    <>
      <div className="flex flex-col gap-3 border-t border-base-300 pt-4">
        <p className="text-sm font-medium" aria-live="polite">
          {`${selectedMedia.length} selected`}
          {hiddenCount > 0 && (
            <span className="text-base-content/70 ml-2">
              {`${hiddenCount} hidden by filters`}
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Set status">
            {(id) => (
              <DropdownSelect
                id={id}
                value={status}
                disabled={disabled}
                onChange={(event) =>
                  setStatus(event.target.value as MediaStatus)
                }
                className="btn-sm w-full sm:w-48"
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
          <Button
            variant="primary"
            size="sm"
            disabled={disabled}
            loading={batch.isPending && batch.variables?.kind === 'status'}
            onClick={() => batch.mutate({ kind: 'status', status })}
          >
            Apply status
          </Button>
          <Button
            appearance="outline"
            size="sm"
            disabled={disabled}
            onClick={() => askForList()}
          >
            <ListPlus className="w-4 h-4" />
            Add to list
          </Button>
          <CompareLink titles={selectedMedia} />
          <Button
            variant="error"
            appearance="outline"
            size="sm"
            disabled={disabled}
            onClick={() => askToRemove()}
          >
            <Trash2 className="w-4 h-4" />
            Remove
          </Button>
        </div>
      </div>
      {dialogs}
    </>
  );
}
