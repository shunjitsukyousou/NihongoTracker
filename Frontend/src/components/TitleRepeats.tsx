import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, RotateCcw, Undo2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { cancelRepeatFn, setRepeatCountFn, startAgainFn, type MediaStatusAnswer } from '../api/trackerApi';
import { useDateFormatting } from '../hooks/useDateFormatting';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';
import { repeatCountText, repeatWords } from '../utils/repeats';
import { forgetLastLoggedVolume } from '../utils/volumes';
import Button from './ui/Button';
import Field from './ui/Field';
import Modal from './ui/Modal';

const MAX_REPEATS = 999;
const CHANGED = ['ImmersionList', 'immersionForecasts', 'currentMedia', 'mediaStats'];

/** Starts a finished title again, and shows how often and when the user finished it. */
export default function TitleRepeats({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const { formatDateOnly } = useDateFormatting();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const { contentId, type } = media;
  const words = repeatWords(type);
  const count = media.repeatCount ?? 0;
  const tracked = media.trackedRepeats ?? 0;
  const dates = media.finishDates ?? [];
  const isOpen = (media.pass ?? 1) > 1 && !media.isCompleted;

  const save = (answer: MediaStatusAnswer) => {
    queryClient.setQueriesData<IMediaDocument>({ queryKey: ['media', contentId, type] }, (before) =>
      before && {
        ...before,
        isCompleted: answer.isCompleted,
        completedAt: answer.completedAt,
        autoCompleteSuppressed: answer.autoCompleteSuppressed,
        mediaStatus: answer.status,
        pass: answer.pass,
        repeatCount: answer.repeatCount,
        trackedRepeats: answer.trackedRepeats,
        finishDates: answer.finishDates,
      });
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) => CHANGED.includes(String(queryKey[0])) || queryKey[1] === 'logs',
    });
    invalidateProgressQueries(queryClient);
  };
  const onError = (failure: unknown) => toast.error(getApiErrorMessage(failure));

  const start = useMutation({
    mutationFn: () => startAgainFn(type, contentId),
    onSuccess: (answer) => {
      if (type === 'manga' || type === 'light-novel') forgetLastLoggedVolume(type, contentId);
      save(answer);
    },
    onError,
  });
  const cancel = useMutation({ mutationFn: () => cancelRepeatFn(type, contentId), onSuccess: save, onError });
  const change = useMutation({
    mutationFn: (value: number) => setRepeatCountFn(type, contentId, value),
    onSuccess: (answer) => {
      save(answer);
      setEditing(false);
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
  });

  const askToCancel = async () => {
    const message = `The title goes back to completed. The logs of this ${words.name} stay.`;
    if (await confirmDialog(message, { title: `Cancel this ${words.name}?`, confirmLabel: `Cancel ${words.name}` })) cancel.mutate();
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(text);
    if (!text.trim() || !Number.isInteger(value) || value < tracked || value > MAX_REPEATS) {
      setError(`Enter a whole number from ${tracked} to ${MAX_REPEATS}.`);
      return;
    }
    change.mutate(value);
  };

  if (!dates.length && !media.isCompleted) return null;
  return (
    <section className="space-y-2" aria-label="Repeats">
      {media.isCompleted && (
        <Button appearance="outline" block loading={start.isPending} onClick={() => start.mutate()}>
          <RotateCcw className="w-4 h-4" />
          Start again
        </Button>
      )}
      {isOpen && (
        <Button appearance="ghost" block loading={cancel.isPending} onClick={() => void askToCancel()}>
          <Undo2 className="w-4 h-4" />
          {`Cancel ${words.name}`}
        </Button>
      )}
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>{repeatCountText(type, count)}</span>
        <Button
          appearance="ghost"
          size="sm"
          shape="square"
          aria-label="Change the count"
          onClick={() => {
            setText(String(count));
            setError('');
            setEditing(true);
          }}
        >
          <Pencil className="w-4 h-4" />
        </Button>
      </div>
      {dates.length > 1 && (
        <ol className="text-xs text-base-content/70" aria-label="Finished on">
          {dates.map((date) => (
            <li key={date} className="flex justify-between gap-2">
              <span>Finished</span>
              <span>{formatDateOnly(new Date(date))}</span>
            </li>
          ))}
        </ol>
      )}
      <Modal open={editing} onClose={() => setEditing(false)} title="Change the count" size="sm">
        <form onSubmit={submit} noValidate>
          <Field label={`Times ${words.done.toLowerCase()}`} error={error}>
            {(id) => (
              <input
                id={id}
                className="input w-full focus:input-primary"
                inputMode="numeric"
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            )}
          </Field>
          <div className="modal-action">
            <Button appearance="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={change.isPending}>Save</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
