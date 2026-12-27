import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { chooseWordFieldFn, getAnkiFieldsFn, type IAnkiDeck } from '../../api/ankiApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import QueryError from '../ui/QueryError';
import Spinner from '../ui/Spinner';

interface AnkiWordsModalProps {
  deck: IAnkiDeck;
  onClose: () => void;
}

/** Chooses the field that has the word on the cards of a deck. */
export default function AnkiWordsModal({ deck, onClose }: AnkiWordsModalProps) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<string | null>(null);
  const fields = useQuery({ queryKey: ['ankiFields', deck._id], queryFn: () => getAnkiFieldsFn(deck._id), retry: false });
  const field = chosen ?? deck.wordField ?? fields.data?.suggested ?? '';

  const save = useMutation({
    mutationFn: (value: string | null) => chooseWordFieldFn(deck._id, value),
    onSuccess: (report, value) => {
      if (value) toast.success(`${numberText(report.words)} known ${plural(report.words, 'word', 'words')}`);
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () =>
      Promise.all(
        ['anki', 'knownWords', 'ImmersionList'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Known words"
      actions={
        <>
          {deck.wordField && (
            <Button variant="error" appearance="outline" disabled={save.isPending} onClick={() => save.mutate(null)}>
              Do not use this deck
            </Button>
          )}
          <Button variant="primary" loading={save.isPending} onClick={() => field && save.mutate(field)}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm">
          The list of titles shows how much of the words of a title you know. A word counts as known when its card has an
          interval of 21 days or more. Only words with kanji count.
        </p>
        {fields.isPending ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : fields.isError ? (
          <QueryError error={fields.error} onRetry={() => void fields.refetch()} />
        ) : fields.data.fields.length === 0 ? (
          <p className="text-sm text-base-content/70">This deck has no cards.</p>
        ) : (
          <fieldset className="space-y-1">
            <legend className="pb-1 text-sm font-medium">Field with the word</legend>
            {fields.data.fields.map(({ name, example }) => (
              <label key={name} className="flex cursor-pointer items-center gap-3 rounded-field px-2 py-1.5 hover:bg-base-200">
                <input
                  type="radio"
                  name="word-field"
                  className="radio radio-primary radio-sm"
                  checked={field === name}
                  onChange={() => setChosen(name)}
                />
                <span className="shrink-0">{name}</span>
                <span className="min-w-0 truncate text-sm text-base-content/70" lang="ja">
                  {example}
                </span>
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Modal>
  );
}
