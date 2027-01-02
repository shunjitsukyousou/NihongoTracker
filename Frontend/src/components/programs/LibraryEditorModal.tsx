import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { AppWindow, Monitor, RefreshCw } from 'lucide-react';
import { saveLibraryEntryFn, type ILibraryEntry, type LibraryTitle } from '../../api/libraryApi';
import { CUSTOM_PROGRAM, getOpenWindowsFn, type IOpenWindow, type IProgramStatus } from '../../api/programsApi';
import { useProgramForm } from '../../hooks/useProgramForm';
import type { ILog } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { linkKind, type LinkKind } from '../../utils/library';
import { LOG_TYPE_OPTIONS } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import Field from '../ui/Field';
import Modal from '../ui/Modal';
import Spinner from '../ui/Spinner';
import { ProgramFolderFields, ProgramOptionFields, ProgramPathField } from './ProgramFields';
import TitleSearch from './TitleSearch';

type Mode = 'title' | 'custom';
export type EditorFocus = 'link' | 'path';

const LINK_HINTS: Partial<Record<LinkKind, string>> = {
  none: 'The page where you download it, or a magnet.',
  page: 'Opens in your browser.',
  magnet: 'Opens in your torrent program.',
};

interface LibraryEditorModalProps {
  /** The entry to edit. Without it, the dialog adds one. */
  entry: ILibraryEntry | null;
  /** The title for a new entry. */
  title?: LibraryTitle;
  focus?: EditorFocus;
  status: IProgramStatus;
  onClose: () => void;
  onDelete?: (entry: ILibraryEntry) => void;
}

/** Adds or edits an entry of the library, and its program on this computer. */
export default function LibraryEditorModal({ entry, title, focus, status, onClose, onDelete }: LibraryEditorModalProps) {
  const queryClient = useQueryClient();
  const values = useProgramForm(entry?.program);
  const { form, setPath } = values;
  const isCustom = entry?.type === CUSTOM_PROGRAM;
  const saved = entry && !isCustom ? (entry.media as LibraryTitle) : null;
  const [mode, setMode] = useState<Mode>(isCustom ? 'custom' : 'title');
  const [target, setTarget] = useState<LibraryTitle | null>(saved ?? title ?? null);
  const [name, setName] = useState(isCustom ? entry.media.title.contentTitleNative : '');
  const [logType, setLogType] = useState<ILog['type']>(entry?.logType ?? 'vn');
  const [query, setQuery] = useState(entry ? getMediaDisplayTitle(entry.media) : '');
  const [link, setLink] = useState(entry?.link ?? '');
  const [hasTried, setHasTried] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);
  const kind = linkKind(link);
  const hasProgram = form.path.trim() !== '';

  useEffect(() => {
    if (focus) (focus === 'link' ? linkRef : pathRef).current?.focus();
  }, [focus]);

  const windows = useQuery({
    queryKey: ['programs', 'windows'],
    queryFn: getOpenWindowsFn,
    enabled: !entry && status.tracking,
    staleTime: 0,
  });

  const chooseWindow = (item: IOpenWindow) => {
    setPath(item.path, item.process.toLowerCase());
    setQuery(item.query);
    if (!name) setName(item.query || item.title);
  };

  const save = useMutation({
    mutationFn: () =>
      saveLibraryEntryFn(entry, {
        // The server keeps what it knows of an unchanged title.
        ...(mode === 'custom' ? { name, logType } : target !== saved ? { title: target! } : {}),
        link,
        program: hasProgram ? form : entry?.program ? null : undefined,
      }),
    onSuccess: (item) => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      toast.success(`${getMediaDisplayTitle(item.media)} saved`);
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const submit = () => {
    setHasTried(true);
    if (mode === 'title' && !target) toast.error('Choose a title or switch to a custom name.');
    else if (mode === 'custom' && !name.trim()) toast.error('Enter a name for the program.');
    else if (kind === 'wrong') linkRef.current?.focus();
    else save.mutate();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={entry ? <>Edit <span lang={titleLang(entry.media)}>{getMediaDisplayTitle(entry.media)}</span></> : 'Add to library'}
      actions={
        <>
          {entry && onDelete && (
            <Button variant="error" appearance="ghost" className="mr-auto" disabled={save.isPending} onClick={() => onDelete(entry)}>
              Delete from library
            </Button>
          )}
          <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>Save</Button>
        </>
      }
    >
      <div className="space-y-5">
        {!entry && !title && status.tracking && (
          <OpenWindows
            windows={windows.data}
            isPending={windows.isPending}
            isFetching={windows.isFetching}
            chosen={form.path}
            onChoose={chooseWindow}
            onRefresh={() => void windows.refetch()}
          />
        )}

        <section className="space-y-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <RefreshCw className="size-4 text-info" aria-hidden="true" />
            On all your computers
          </h3>
          <div className="join" role="group" aria-label="What is it?">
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
          {mode === 'custom' ? (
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
                  onChange={(event) => setLogType(event.target.value as ILog['type'])}
                >
                  {[...LOG_TYPE_OPTIONS, { value: 'other' as const, label: 'Other' as const }].map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </DropdownSelect>
              </Field>
            </div>
          ) : target ? (
            <div className="surface-muted flex items-center gap-3 p-3">
              <MediaCover type={target.type} media={target} className="h-14 w-10" />
              <span className="min-w-0 flex-1 truncate font-medium" lang={titleLang(target)}>{getMediaDisplayTitle(target)}</span>
              <Button size="sm" onClick={() => setTarget(null)}>Change</Button>
            </div>
          ) : (
            <TitleSearch query={query} disabled={save.isPending} onPick={setTarget} />
          )}
          <Field
            label="Download link"
            hint={LINK_HINTS[kind] ?? LINK_HINTS.none}
            error={hasTried && kind === 'wrong' ? 'Enter a link that starts with https:// or magnet:' : undefined}
          >
            {(id) => (
              <input
                id={id}
                ref={linkRef}
                className="input w-full focus:input-primary"
                value={link}
                placeholder="https:// or magnet:"
                spellCheck={false}
                onChange={(event) => setLink(event.target.value)}
              />
            )}
          </Field>
        </section>

        <section className="space-y-1 border-t border-base-content/10 pt-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Monitor className="size-4 text-success" aria-hidden="true" />
            {status.computer ? `Only on this computer (${status.computer})` : 'Only on this computer'}
          </h3>
          {entry?.state === 'missing' && form.path === entry.program?.path && (
            <p className="text-sm text-warning">The program is not at this path now.</p>
          )}
          <ProgramPathField
            program={values}
            canPick={status.canPick}
            inputRef={pathRef}
            hint={hasProgram ? undefined : 'You can leave this empty until it is installed.'}
          />
          {hasProgram && (
            <>
              <ProgramFolderFields
                program={values}
                canPick={status.canPick}
                title={mode === 'title' && target ? getMediaDisplayTitle(target) : ''}
              />
              <ProgramOptionFields program={values} tracking={status.tracking} />
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}

interface OpenWindowsProps {
  windows: IOpenWindow[] | undefined;
  isPending: boolean;
  isFetching: boolean;
  /** The path of the chosen program. */
  chosen: string;
  onChoose: (window: IOpenWindow) => void;
  onRefresh: () => void;
}

function OpenWindows({ windows, isPending, isFetching, chosen, onChoose, onRefresh }: OpenWindowsProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Open windows</h3>
        <Button size="sm" appearance="ghost" disabled={isFetching} onClick={onRefresh}>
          <RefreshCw className="size-4" />
          Refresh
        </Button>
      </div>
      {isPending ? (
        <div className="flex justify-center py-2"><Spinner /></div>
      ) : windows && windows.length > 0 ? (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {windows.map((window) => (
            <li key={window.path}>
              <button
                type="button"
                className={
                  window.path === chosen
                    ? 'surface-muted flex w-full items-center gap-2 bg-primary/10 px-3 py-2 text-left'
                    : 'surface-muted flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-base-200'
                }
                onClick={() => onChoose(window)}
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
  );
}
