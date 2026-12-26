import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Field from '../ui/Field';
import ImmersionLanguagePicker from '../ImmersionLanguagePicker';
import { createLogOnceFn } from '../../api/trackerApi';
import { updateAnkiDeckFn, type IAnkiDeck } from '../../api/ankiApi';
import type { ICreateLog } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { invalidateLogScreenQueries } from '../../utils/logQueryInvalidation';
import { measuredMinutes } from '../../utils/playTime';
import { ankiLogKey } from '../../utils/timeToLog';
import { useUserDataStore } from '../../store/userData';

interface AnkiLogModalProps {
  /** The deck at the time of the press, so the reviews that the log covers stay fixed. */
  deck: IAnkiDeck;
  onClose: () => void;
}

/** Logs the time of an Anki deck as an `other` log in the language of the deck. */
export default function AnkiLogModal({ deck, onClose }: AnkiLogModalProps) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const until = deck.pending && deck.pending.until > deck.loggedUntil ? deck.pending.until : null;
  const initialMinutes = deck.pending?.time ? measuredMinutes(deck.pending.time / 1000) : 0;
  const [hours, setHours] = useState(Math.floor(initialMinutes / 60));
  const [minutes, setMinutes] = useState(initialMinutes % 60);
  const [language, setLanguage] = useState(deck.language);
  const [description, setDescription] = useState(`Anki: ${deck.name}`);
  const [timeError, setTimeError] = useState(false);

  const onError = (error: unknown) => toast.error(getApiErrorMessage(error));
  const create = useMutation({
    // Without new reviews, the deck does not change, so a second log needs a key of its own.
    mutationFn: (log: ICreateLog) => createLogOnceFn(log, until ? ankiLogKey(deck) : undefined),
    onSuccess: async () => {
      for (const key of ['logs', 'userStats', 'recentLogs', 'dailyGoals']) {
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes(key) });
      }
      invalidateLogScreenQueries(queryClient, 'other', username);
      toast.success('Anki time logged');
      onClose();
      if (until) await updateAnkiDeckFn(deck._id, { loggedUntil: until }).catch(onError);
      await queryClient.invalidateQueries({ queryKey: ['anki'] });
    },
    onError,
  });

  const total = hours * 60 + minutes;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (total <= 0) {
      setTimeError(true);
      return;
    }
    create.mutate({
      type: 'other',
      description: description.trim() || `Anki: ${deck.name}`,
      time: total,
      date: new Date(),
      language,
      isAdult: false,
    });
  };

  const readNumber = (value: string) => Math.max(0, Math.floor(Number(value) || 0));

  return (
    <Modal open onClose={onClose} title={`Log ${deck.name}`} size="sm">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Time" error={timeError ? 'Enter the time' : undefined}>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              className="input w-full focus:input-primary"
              aria-label="Hours"
              placeholder="Hours"
              value={hours}
              onChange={(event) => {
                setHours(readNumber(event.target.value));
                setTimeError(false);
              }}
            />
            <input
              type="number"
              min={0}
              max={59}
              className="input w-full focus:input-primary"
              aria-label="Minutes"
              placeholder="Minutes"
              value={minutes}
              onChange={(event) => {
                setMinutes(readNumber(event.target.value));
                setTimeError(false);
              }}
            />
          </div>
        </Field>
        <Field label="Description">
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={description}
              maxLength={200}
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </Field>
        <ImmersionLanguagePicker value={language} onChange={setLanguage} />
        <div className="modal-action">
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Log
          </Button>
        </div>
      </form>
    </Modal>
  );
}
