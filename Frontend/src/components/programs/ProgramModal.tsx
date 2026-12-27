import { type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import type { IMediaDocument } from '../../types';
import {
  removeProgramFn,
  saveProgramFn,
  type IProgram,
} from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { titleLang } from '../../utils/mediaTitle';
import { useProgramForm } from '../../hooks/useProgramForm';
import { ProgramFolderFields, ProgramOptionFields, ProgramPathField } from './ProgramFields';

interface ProgramModalProps {
  open: boolean;
  onClose: () => void;
  media: IMediaDocument;
  program: IProgram | null;
  canPick: boolean;
  tracking: boolean;
}

export default function ProgramModal({ open, onClose, media, program, canPick, tracking }: ProgramModalProps) {
  const queryClient = useQueryClient();
  const form = useProgramForm(open, program);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['programs'] });
  };

  const save = useMutation({
    mutationFn: () => saveProgramFn(media, form.form),
    onSuccess: () => {
      refresh();
      toast.success('Program saved');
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

  const confirmRemove = async () => {
    if (await confirmDialog('Unlink the program from this title? Tracked sessions stay.', { destructive: true, confirmLabel: 'Unlink' })) {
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
      title={<>Program for <span lang={titleLang(media)}>{media.title.contentTitleNative}</span></>}
    >
      <form className="space-y-2" onSubmit={submit}>
        <ProgramPathField program={form} canPick={canPick} />
        <ProgramFolderFields program={form} canPick={canPick} title={media.title.contentTitleNative} />
        <ProgramOptionFields program={form} tracking={tracking} />
        <div className="modal-action">
          {program && (
            <Button variant="error" appearance="ghost" className="mr-auto" disabled={busy} onClick={() => void confirmRemove()}>
              Unlink
            </Button>
          )}
          <Button appearance="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending} disabled={remove.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
