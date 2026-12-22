import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStemSettingsFn, updateStemSettingsFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import Spinner from '../../components/ui/Spinner';
import { getApiErrorMessage } from '../../utils/apiError';
import { stemKeys } from '../queryKeys';
import { useStemChange } from '../queries';

export default function ReviewSettingsModal({ onClose }: { onClose: () => void }) {
  const { data, isError, error, refetch } = useQuery({ queryKey: stemKeys.settings, queryFn: getStemSettingsFn });
  const [chosen, setChosen] = useState<number | null>(null);
  const percent = chosen ?? Math.round((data?.desiredRetention ?? 0.9) * 100);
  const save = useStemChange(() => updateStemSettingsFn({ desiredRetention: percent / 100 }), {
    showsError: true,
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title="Review settings"
      size="sm"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!data} loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Save
          </Button>
        </>
      }
    >
      {data ? (
        <Field
          label={`Desired retention: ${percent}%`}
          hint="A higher value means more reviews. It changes all due dates."
          error={save.error ? getApiErrorMessage(save.error) : undefined}
        >
          {(id) => (
            <input
              id={id}
              type="range"
              className="range range-primary w-full"
              min={80}
              max={95}
              value={percent}
              onChange={(event) => setChosen(Number(event.target.value))}
            />
          )}
        </Field>
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : (
        <Spinner />
      )}
    </Modal>
  );
}
