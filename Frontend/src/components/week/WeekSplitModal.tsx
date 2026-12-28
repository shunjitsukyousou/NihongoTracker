import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { setWeekSplitFn } from '../../api/trackerApi';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { languageName } from '../../utils/immersionLanguages';
import { readSplit, splitSum, STEM_PART } from '../../utils/weekSplit';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import PartDot from './PartDot';

/** Sets the part of the week for each language and for STEM. */
export default function WeekSplitModal({ split, onClose }: { split: Record<string, number>; onClose: () => void }) {
  const learned = useImmersionLanguages();
  // A language that the user does not learn anymore can still have a part.
  const ids = [...new Set([...learned, ...Object.keys(split).filter((id) => id !== STEM_PART), STEM_PART])];
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(ids.map((id) => [id, split[id] ? String(split[id]) : '']))
  );
  const [hasError, setHasError] = useState(false);
  const save = useMutation({
    mutationFn: setWeekSplitFn,
    onSuccess: (weekSplit) => {
      const { user, setUser } = useUserDataStore.getState();
      if (user?.settings) setUser({ ...user, settings: { ...user.settings, weekSplit } });
      onClose();
    },
  });
  const sum = splitSum(typed);

  const submit = () => {
    const parts = readSplit(typed);
    setHasError(!parts);
    if (parts && !save.isPending) save.mutate(parts);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Split of the week"
      size="sm"
      actions={
        <>
          {Object.keys(split).length > 0 && (
            <Button appearance="ghost" className="mr-auto" disabled={save.isPending} onClick={() => save.mutate({})}>
              Remove
            </Button>
          )}
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="week-split-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="week-split-form"
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {ids.map((id) => (
          <label key={id} className="flex items-center gap-2">
            <PartDot id={id} />
            <span className="min-w-0 flex-1 truncate">{id === STEM_PART ? 'STEM' : languageName(id)}</span>
            <input
              inputMode="numeric"
              className="input w-20 text-right focus:input-primary"
              placeholder="0"
              value={typed[id]}
              onChange={(event) => {
                setTyped({ ...typed, [id]: event.target.value });
                setHasError(false);
              }}
            />
            <span aria-hidden="true">%</span>
          </label>
        ))}
        <p className="flex justify-between border-t border-base-300 pt-3 font-medium tabular-nums">
          <span>Total</span>
          <span>{sum}%</span>
        </p>
        {(hasError || save.error) && (
          <p role="alert" className="text-sm text-error">
            {hasError ? 'Enter whole numbers that add up to 100%.' : getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}
