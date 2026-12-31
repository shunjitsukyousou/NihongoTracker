import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { AppWindow, RefreshCw } from 'lucide-react';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';
import DropdownSelect from '../ui/DropdownSelect';
import TitleSearch, { type SearchType } from './TitleSearch';
import type { ILog, SearchResultType } from '../../types';
import {
  CUSTOM_PROGRAM,
  getOpenWindowsFn,
  removeProgramFn,
  saveCustomProgramFn,
  saveProgramFn,
  type IOpenWindow,
  type IProgram,
  type IProgramStatus,
} from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { LOG_TYPE_OPTIONS } from '../../utils/logTypes';
import { titleLang } from '../../utils/mediaTitle';
import { useProgramForm } from '../../hooks/useProgramForm';
import { ProgramFolderFields, ProgramOptionFields, ProgramPathField } from './ProgramFields';

type Mode = 'title' | 'custom';
type Target = Pick<SearchResultType, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'isAdultImage'>;

interface ProgramEditorModalProps {
  open: boolean;
  onClose: () => void;
  /** The program to edit. Without it, the modal adds a program. */
  program?: IProgram | null;
  status: IProgramStatus;
}

/** Adds or edits any program: a title from the media sources, or a name of the user. */
export default function ProgramEditorModal({ open, onClose, program, status }: ProgramEditorModalProps) {
  const queryClient = useQueryClient();
  const values = useProgramForm(open, program);
  const { form, setPath } = values;
  const [mode, setMode] = useState<Mode>('title');
  const [target, setTarget] = useState<Target | null>(null);
  const [name, setName] = useState('');
  const [logType, setLogType] = useState<NonNullable<ILog['type']>>('other');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const isCustom = program?.type === CUSTOM_PROGRAM;
    setMode(isCustom ? 'custom' : 'title');
    setTarget(program && !isCustom ? (program.media as Target) : null);
    setName(isCustom ? program.media.title.contentTitleNative : '');
    setLogType(program?.logType ?? 'other');
    setQuery(program ? program.media.title.contentTitleNative : '');
  }, [open, program]);

  const windows = useQuery({
    queryKey: ['programs', 'windows'],
    queryFn: getOpenWindowsFn,
    enabled: open && !program && status.tracking,
    staleTime: 0,
  });

  const chooseWindow = (item: IOpenWindow) => {
    setPath(item.path, item.process.toLowerCase());
    setQuery(item.query);
    if (!name) setName(item.query || item.title);
  };

  const save = useMutation({
    mutationFn: async () => {
      const saved =
        mode === 'custom'
          ? await saveCustomProgramFn(
              { ...form, name, logType },
              program?.type === CUSTOM_PROGRAM ? program.mediaId : undefined
            )
          : await saveProgramFn(target as Target & { type: SearchType }, form);
      // A program that moves to another title or to a custom name leaves its old place.
      if (program && program._id !== saved._id) {
        await removeProgramFn(program.type, program.mediaId);
      }
      return saved;
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      toast.success(`${saved.media.title.contentTitleNative} saved`);
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => removeProgramFn(program!.type, program!.mediaId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const confirmRemove = async () => {
    if (await confirmDialog('Unlink the program from this title? Tracked sessions stay.', { destructive: true, confirmLabel: 'Unlink' })) {
      remove.mutate();
    }
  };

  const submit = () => {
    if (mode === 'title' && !target) {
      toast.error('Choose a title or switch to a custom name.');
      return;
    }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        program
          ? <>Edit <span lang={titleLang(program.media)}>{program.media.title.contentTitleNative}</span></>
          : 'Add program'
      }
      actions={
        <>
          {program && (
            <Button
              variant="error"
              appearance="ghost"
              className="mr-auto"
              disabled={save.isPending || remove.isPending}
              onClick={() => void confirmRemove()}
            >
              Unlink
            </Button>
          )}
          <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!program && status.tracking && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Open windows</h3>
              <Button
                size="sm"
                appearance="ghost"
                disabled={windows.isFetching}
                onClick={() => void windows.refetch()}
              >
                <RefreshCw className="size-4" />
                Refresh
              </Button>
            </div>
            {windows.isPending ? (
              <div className="flex justify-center py-2"><Spinner /></div>
            ) : windows.data && windows.data.length > 0 ? (
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {windows.data.map((window) => (
                  <li key={window.path}>
                    <button
                      type="button"
                      className={
                        window.path === form.path
                          ? 'surface-muted flex w-full items-center gap-2 bg-primary/10 px-3 py-2 text-left'
                          : 'surface-muted flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-base-200'
                      }
                      onClick={() => chooseWindow(window)}
                    >
                      <AppWindow className="size-4 shrink-0 text-base-content/70" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{window.title}</span>
                        <span className="block truncate text-xs text-base-content/70">{window.process}</span>
                      </span>
                      {window.linked && <span className="badge badge-ghost badge-sm">Added</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-base-content/70">No other windows are open.</p>
            )}
          </div>
        )}

        <ProgramPathField program={values} canPick={status.canPick} />

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">What is it?</h3>
          <div className="join" role="group">
            {(['title', 'custom'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={option === mode ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
                aria-pressed={option === mode}
                onClick={() => setMode(option)}
              >
                {option === 'title' ? 'A title' : 'Custom name'}
              </button>
            ))}
          </div>
          {mode === 'title' ? (
            target ? (
              <div className="surface-muted flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1 truncate font-medium" lang={titleLang(target)}>{target.title.contentTitleNative}</span>
                <Button size="sm" onClick={() => setTarget(null)}>Change</Button>
              </div>
            ) : (
              <TitleSearch query={query} disabled={save.isPending} onPick={setTarget} />
            )
          ) : (
            <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
              <Field label="Name" required>
                {(id) => (
                  <input
                    id={id}
                    className="input w-full focus:input-primary"
                    value={name}
                    maxLength={200}
                    onChange={(event) => setName(event.target.value)}
                  />
                )}
              </Field>
              <Field label="Log type">
                <DropdownSelect
                  className="select w-full"
                  aria-label="Log type"
                  value={logType}
                  onChange={(event) => setLogType(event.target.value as NonNullable<ILog['type']>)}
                >
                  {[...LOG_TYPE_OPTIONS, { value: 'other' as const, label: 'Other' as const }].map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </DropdownSelect>
              </Field>
            </div>
          )}
        </div>

        <ProgramFolderFields
          program={values}
          canPick={status.canPick}
          title={mode === 'title' ? (target?.title.contentTitleNative ?? '') : ''}
        />
        <ProgramOptionFields program={values} tracking={status.tracking} />
      </div>
    </Modal>
  );
}
