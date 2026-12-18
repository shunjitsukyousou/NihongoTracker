import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { AppWindow, FolderOpen, RefreshCw } from 'lucide-react';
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
  pickProgramFn,
  removeProgramFn,
  saveCustomProgramFn,
  saveProgramFn,
  type IOpenWindow,
  type IProgram,
  type IProgramInput,
  type IProgramStatus,
} from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { LOG_TYPE_OPTIONS } from '../../utils/logTypes';

type Mode = 'title' | 'custom';
type Target = Pick<SearchResultType, 'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult'>;

interface ProgramEditorModalProps {
  open: boolean;
  onClose: () => void;
  /** The program to edit. Without it, the modal adds a program. */
  program?: IProgram | null;
  status: IProgramStatus;
}

const EMPTY: IProgramInput = { path: '', arguments: '', processName: '', track: true };

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? '';
}

/** Adds or edits any program: a title from the media sources, or a name of the user. */
export default function ProgramEditorModal({ open, onClose, program, status }: ProgramEditorModalProps) {
  const { t } = useTranslation('desktop');
  const { t: tCommon } = useTranslation('common');
  const queryClient = useQueryClient();
  const [form, setForm] = useState<IProgramInput>(EMPTY);
  const [mode, setMode] = useState<Mode>('title');
  const [target, setTarget] = useState<Target | null>(null);
  const [name, setName] = useState('');
  const [logType, setLogType] = useState<NonNullable<ILog['type']>>('other');
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    const isCustom = program?.type === CUSTOM_PROGRAM;
    setForm(
      program
        ? { path: program.path, arguments: program.arguments, processName: program.processName, track: program.track }
        : EMPTY
    );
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
    meta: { persist: false },
  });

  const setPath = (path: string, processName?: string) => {
    setForm((current) => ({
      ...current,
      path,
      // A new file usually means a new process name, unless the user typed another one.
      processName:
        processName ??
        (!current.processName || current.processName === fileName(current.path).toLowerCase()
          ? fileName(path).toLowerCase()
          : current.processName),
    }));
  };

  const chooseWindow = (item: IOpenWindow) => {
    setPath(item.path, item.process.toLowerCase());
    setQuery(item.query);
    if (!name) setName(item.query || item.title);
  };

  const pick = async () => {
    setPicking(true);
    try {
      const path = await pickProgramFn();
      if (path) setPath(path);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setPicking(false);
    }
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
      toast.success(t('programs.editor.saved', { name: saved.media.title.contentTitleNative }));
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
    if (await confirmDialog(t('programs.removeConfirm'), { destructive: true, confirmLabel: t('programs.remove') })) {
      remove.mutate();
    }
  };

  const submit = () => {
    if (mode === 'title' && !target) {
      toast.error(t('programs.editor.chooseTitle'));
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
          ? t('programs.editor.editTitle', { name: program.media.title.contentTitleNative })
          : t('programs.editor.addTitle')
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
              {t('programs.remove')}
            </Button>
          )}
          <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>
            {tCommon('cancel')}
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            {t('programs.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!program && status.tracking && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t('programs.editor.openWindows')}</h3>
              <Button
                size="sm"
                appearance="ghost"
                disabled={windows.isFetching}
                onClick={() => void windows.refetch()}
              >
                <RefreshCw className="size-4" />
                {t('programs.editor.refresh')}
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
                      {window.linked && <span className="badge badge-ghost badge-sm">{t('programs.editor.alreadyLinked')}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-base-content/70">{t('programs.editor.noWindows')}</p>
            )}
          </div>
        )}

        <Field label={t('programs.path')} required>
          {(id) => (
            <div className="join w-full">
              <input
                id={id}
                className="input join-item w-full focus:input-primary"
                value={form.path}
                placeholder={t('programs.pathPlaceholder')}
                spellCheck={false}
                onChange={(event) => setPath(event.target.value)}
              />
              {status.canPick && (
                <Button className="join-item" appearance="outline" loading={picking} onClick={() => void pick()}>
                  <FolderOpen className="size-4" />
                  {t('programs.browse')}
                </Button>
              )}
            </div>
          )}
        </Field>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t('programs.editor.whatIsIt')}</h3>
          <div className="join" role="group">
            {(['title', 'custom'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={option === mode ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
                aria-pressed={option === mode}
                onClick={() => setMode(option)}
              >
                {option === 'title' ? t('programs.editor.modeTitle') : t('programs.editor.modeCustom')}
              </button>
            ))}
          </div>
          {mode === 'title' ? (
            target ? (
              <div className="surface-muted flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1 truncate font-medium">{target.title.contentTitleNative}</span>
                <Button size="sm" onClick={() => setTarget(null)}>{t('programs.editor.change')}</Button>
              </div>
            ) : (
              <TitleSearch query={query} disabled={save.isPending} onPick={setTarget} />
            )
          ) : (
            <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
              <Field label={t('programs.editor.name')} required>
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
              <Field label={t('programs.editor.logType')}>
                <DropdownSelect
                  className="select w-full"
                  aria-label={t('programs.editor.logType')}
                  value={logType}
                  onChange={(event) => setLogType(event.target.value as NonNullable<ILog['type']>)}
                >
                  {[...LOG_TYPE_OPTIONS, { value: 'other' as const, labelKey: 'mediaTypes.other' as const }].map((option) => (
                    <option key={option.value} value={option.value}>{tCommon(option.labelKey)}</option>
                  ))}
                </DropdownSelect>
              </Field>
            </div>
          )}
        </div>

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
        {status.tracking && (
          <>
            <label className="flex items-center gap-3">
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
      </div>
    </Modal>
  );
}
