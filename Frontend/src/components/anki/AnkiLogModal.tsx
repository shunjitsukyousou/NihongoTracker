import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Field from '../ui/Field';
import ImmersionLanguagePicker from '../ImmersionLanguagePicker';
import { createLogFn } from '../../api/trackerApi';
import type { IAnkiDeck } from '../../api/ankiApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { invalidateLogScreenQueries } from '../../utils/logQueryInvalidation';
import { useUserDataStore } from '../../store/userData';

interface AnkiLogModalProps {
  deck: IAnkiDeck;
  /** Minutes from the review time of Anki. 0 when Anki has none. */
  initialMinutes: number;
  onClose: () => void;
  onLogged: () => void | Promise<void>;
}

/** Logs the time of an Anki deck as an `other` log in the language of the deck. */
export default function AnkiLogModal({ deck, initialMinutes, onClose, onLogged }: AnkiLogModalProps) {
  const { t } = useTranslation('anki');
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const [hours, setHours] = useState(Math.floor(initialMinutes / 60));
  const [minutes, setMinutes] = useState(initialMinutes % 60);
  const [language, setLanguage] = useState(deck.language);
  const [description, setDescription] = useState(t('logDescription', { deck: deck.name }));
  const [timeError, setTimeError] = useState(false);

  const create = useMutation({
    mutationFn: createLogFn,
    onSuccess: async () => {
      for (const key of ['logs', 'userStats', 'recentLogs', 'dailyGoals']) {
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes(key) });
      }
      invalidateLogScreenQueries(queryClient, 'other', username);
      toast.success(t('logged'));
      await onLogged();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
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
      description: description.trim() || t('logDescription', { deck: deck.name }),
      time: total,
      date: new Date(),
      language,
      private: false,
      isAdult: false,
    });
  };

  const readNumber = (value: string) => Math.max(0, Math.floor(Number(value) || 0));

  return (
    <Modal open onClose={onClose} title={t('logTitle', { deck: deck.name })} size="sm">
      <form onSubmit={submit} className="space-y-3">
        <Field label={t('time')} error={timeError ? t('timeRequired') : undefined}>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              className="input w-full focus:input-primary"
              aria-label={t('hours')}
              placeholder={t('hours')}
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
              aria-label={t('minutes')}
              placeholder={t('minutes')}
              value={minutes}
              onChange={(event) => {
                setMinutes(readNumber(event.target.value));
                setTimeError(false);
              }}
            />
          </div>
        </Field>
        <Field label={t('description')}>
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
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            {t('log')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
