import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { FolderOpen } from 'lucide-react';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import Button from '../ui/Button';
import type { IMediaDocument } from '../../types';
import {
  pickProgramFn,
  removeProgramFn,
  saveProgramFn,
  type IProgram,
  type IProgramInput,
} from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';

interface ProgramModalProps {
  open: boolean;
  onClose: () => void;
  media: IMediaDocument;
  program: IProgram | null;
  canPick: boolean;
  tracking: boolean;
}

const EMPTY: IProgramInput = { path: '', arguments: '', processName: '', track: true };

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? '';
}

export default function ProgramModal({ open, onClose, media, program, canPick, tracking }: ProgramModalProps) {
  const { t } = useTranslation('desktop');
  const { t: tCommon } = useTranslation('common');
  const queryClient = useQueryClient();
  const [form, setForm] = useState<IProgramInput>(EMPTY);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      program
        ? { path: program.path, arguments: program.arguments, processName: program.processName, track: program.track }
        : EMPTY
    );
  }, [open, program]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['programs'] });
  };

  const save = useMutation({
    mutationFn: () => saveProgramFn(media, form),
    onSuccess: () => {
      refresh();
      toast.success(t('programs.saved'));
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => removeProgramFn(media.type, media.contentId),
    onSuccess: () => {
      refresh();
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const pick = async () => {
    setPicking(true);
    try {
      const path = await pickProgramFn();
      if (path) {
        // A new file usually means a new process name, unless the user typed another one.
        setForm((current) => ({
          ...current,
          path,
          processName:
            !current.processName || current.processName === fileName(current.path).toLowerCase()
              ? fileName(path).toLowerCase()
              : current.processName,
        }));
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setPicking(false);
    }
  };

  const confirmRemove = async () => {
    if (await confirmDialog(t('programs.removeConfirm'), { destructive: true, confirmLabel: t('programs.remove') })) {
      remove.mutate();
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  const busy = save.isPending || remove.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('programs.modalTitle', { title: media.title.contentTitleNative })}
    >
      <form className="space-y-2" onSubmit={submit}>
        <Field label={t('programs.path')} required>
          {(id) => (
            <div className="join w-full">
              <input
                id={id}
                className="input join-item w-full focus:input-primary"
                value={form.path}
                placeholder={t('programs.pathPlaceholder')}
                spellCheck={false}
                onChange={(event) => setForm({ ...form, path: event.target.value })}
              />
              {canPick && (
                <Button className="join-item" appearance="outline" loading={picking} onClick={() => void pick()}>
                  <FolderOpen className="size-4" />
                  {t('programs.browse')}
                </Button>
              )}
            </div>
          )}
        </Field>
        <Field label={t('programs.arguments')}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={form.arguments}
              spellCheck={false}
              onChange={(event) => setForm({ ...form, arguments: event.target.value })}
            />
          )}
        </Field>
        {tracking && (
          <>
            <label className="flex items-center gap-3 py-2">
              <input
                type="checkbox"
                className="toggle toggle-primary"
                checked={form.track}
                onChange={(event) => setForm({ ...form, track: event.target.checked })}
              />
              <span className="text-sm">{t('programs.track')}</span>
            </label>
            {form.track && (
              <Field label={t('programs.processName')} hint={t('programs.processNameHint')}>
                {(id) => (
                  <input
                    id={id}
                    className="input w-full focus:input-primary"
                    value={form.processName}
                    placeholder={fileName(form.path).toLowerCase() || 'game.exe'}
                    spellCheck={false}
                    onChange={(event) => setForm({ ...form, processName: event.target.value })}
                  />
                )}
              </Field>
            )}
          </>
        )}
        <div className="modal-action">
          {program && (
            <Button variant="error" appearance="ghost" className="mr-auto" disabled={busy} onClick={() => void confirmRemove()}>
              {t('programs.remove')}
            </Button>
          )}
          <Button appearance="ghost" disabled={busy} onClick={onClose}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending} disabled={remove.isPending}>
            {t('programs.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
