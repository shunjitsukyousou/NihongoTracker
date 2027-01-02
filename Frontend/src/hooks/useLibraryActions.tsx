import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookOpenText, ExternalLink, FolderOpen, Link2, Magnet, MonitorPlay, MonitorX, Save, Settings2, Trash2, type LucideIcon,
} from 'lucide-react';
import { toast } from 'react-toastify';
import {
  deleteLibraryEntryFn, openLibraryLinkFn, saveLibraryEntryFn, type ILibraryEntry, type LibraryTitle,
} from '../api/libraryApi';
import {
  launchProgramFn, openProgramFolderFn, pickProgramFn, removeProgramFn, setProgramMeikipopFn, type IProgram, type IProgramStatus,
} from '../api/programsApi';
import GameSavesModal from '../components/programs/GameSavesModal';
import LibraryEditorModal, { type EditorFocus } from '../components/programs/LibraryEditorModal';
import type { MenuAction } from '../components/ui/ActionMenu';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { canLaunch, linkKind } from '../utils/library';
import { getMediaDisplayTitle } from '../utils/mediaTitle';
import { programInput, withPath } from './useProgramForm';

/** The button of an entry for what it offers now. */
export interface EntryButton {
  label: string;
  icon: LucideIcon;
  kind: 'launch' | 'link' | 'choose' | 'addLink';
  isLoading: boolean;
  onClick: () => void;
}

interface Editing {
  entry: ILibraryEntry | null;
  title?: LibraryTitle;
  focus?: EditorFocus;
}

const nameOf = ({ media }: Pick<ILibraryEntry, 'media'>) => getMediaDisplayTitle(media);
const showError = (error: unknown) => toast.error(getApiErrorMessage(error));

/** What the owner can do with the entries of the library, with the dialogs for it. */
export function useLibraryActions(status: IProgramStatus | null) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [savesOf, setSavesOf] = useState<IProgram | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['programs'] });

  const launch = useMutation({
    mutationFn: ({ program }: ILibraryEntry) => launchProgramFn(program!.type, program!.mediaId),
    onSuccess: (program) => {
      void refresh();
      toast.success(`${nameOf(program)} started`);
      if (program.meikipopError) toast.warn(`meikipop did not start. ${program.meikipopError}`);
    },
    onError: showError,
  });
  const openLink = useMutation({ mutationFn: openLibraryLinkFn, onError: showError });
  const choose = useMutation({
    mutationFn: async (entry: ILibraryEntry) => {
      const path = await pickProgramFn();
      if (!path) return;
      await saveLibraryEntryFn(entry, { program: withPath(programInput(entry.program), path) });
      toast.success(`${nameOf(entry)} is ready to launch`);
      void refresh();
    },
    onError: showError,
  });
  const openFolder = useMutation({ mutationFn: (program: IProgram) => openProgramFolderFn(program.type, program.mediaId), onError: showError });
  const setMeikipop = useMutation({
    mutationFn: ({ program, on }: { program: IProgram; on: boolean }) => setProgramMeikipopFn(program, on),
    onSuccess: (_, { on }) => {
      if (on && !status?.meikipop) toast.info('Set the path of meikipop in Settings, This computer.');
      return refresh();
    },
    onError: showError,
  });
  const removeHere = useMutation({ mutationFn: (program: IProgram) => removeProgramFn(program.type, program.mediaId), onSuccess: refresh, onError: showError });
  const remove = useMutation({
    mutationFn: deleteLibraryEntryFn,
    onSuccess: () => {
      setEditing(null);
      return refresh();
    },
    onError: showError,
  });

  const askToRemoveHere = async (entry: ILibraryEntry) => {
    const text = `${nameOf(entry)} stays in your library with its link. Its files and its tracked time stay too.`;
    if (await confirmDialog(text, { title: 'Remove from this computer?', confirmLabel: 'Remove', destructive: true })) removeHere.mutate(entry.program!);
  };
  const askToDelete = async (entry: ILibraryEntry) => {
    const text = `${nameOf(entry)} leaves the library on all your computers, with its link. Its files, your logs, and its tracked time stay.`;
    if (await confirmDialog(text, { title: 'Delete from library?', confirmLabel: 'Delete', destructive: true })) remove.mutate(entry);
  };

  const linkParts = (entry: ILibraryEntry) =>
    linkKind(entry.link) === 'magnet' ? { label: 'Open magnet', icon: Magnet } : { label: 'Download page', icon: ExternalLink };
  const isLoading = (change: { isPending: boolean; variables?: ILibraryEntry }, entry: ILibraryEntry) =>
    change.isPending && change.variables?._id === entry._id;

  /** The main button first, and the second one when there is one. */
  const buttonsOf = (entry: ILibraryEntry): EntryButton[] => {
    if (canLaunch(entry))
      return [{ kind: 'launch', label: 'Launch', icon: MonitorPlay, isLoading: isLoading(launch, entry), onClick: () => launch.mutate(entry) }];
    const program: EntryButton = {
      kind: 'choose',
      label: 'Choose program',
      icon: FolderOpen,
      isLoading: isLoading(choose, entry),
      // Without the dialog of the system, the owner types the path.
      onClick: () => (status?.canPick ? choose.mutate(entry) : setEditing({ entry, focus: 'path' })),
    };
    return entry.link
      ? [{ kind: 'link', ...linkParts(entry), isLoading: isLoading(openLink, entry), onClick: () => openLink.mutate(entry) }, program]
      : [program, { kind: 'addLink', label: 'Add a link', icon: Link2, isLoading: false, onClick: () => setEditing({ entry, focus: 'link' }) }];
  };

  const menuOf = (entry: ILibraryEntry): MenuAction[] => {
    const { program } = entry;
    const actions: MenuAction[] = [{ label: 'Edit', icon: Settings2, onSelect: () => setEditing({ entry }) }];
    if (program) {
      if (canLaunch(entry) && entry.state !== 'away') {
        actions.push({ label: 'Open folder', icon: FolderOpen, onSelect: () => openFolder.mutate(program) });
      }
      if (program.savesFolder || (program.savesFiles ?? []).length > 0) {
        actions.push({ label: 'Saves', icon: Save, onSelect: () => setSavesOf(program) });
      }
      if (entry.link && canLaunch(entry)) actions.push({ ...linkParts(entry), onSelect: () => openLink.mutate(entry) });
      const on = program.meikipop !== false;
      actions.push(
        { label: 'Start meikipop too', icon: BookOpenText, checked: on, onSelect: () => setMeikipop.mutate({ program, on: !on }) },
        { label: 'Remove from this computer', icon: MonitorX, onSelect: () => void askToRemoveHere(entry) },
      );
    }
    actions.push({ label: 'Delete from library', icon: Trash2, destructive: true, onSelect: () => void askToDelete(entry) });
    return actions;
  };

  const dialogs = status && (
    <>
      {savesOf && <GameSavesModal program={savesOf} onClose={() => setSavesOf(null)} />}
      {editing && (
        <LibraryEditorModal
          entry={editing.entry}
          title={editing.title}
          focus={editing.focus}
          status={status}
          onClose={() => setEditing(null)}
          onDelete={askToDelete}
        />
      )}
    </>
  );

  return {
    buttonsOf,
    menuOf,
    edit: (entry: ILibraryEntry) => setEditing({ entry }),
    add: (title?: LibraryTitle) => setEditing({ entry: null, title }),
    dialogs,
  };
}

export type LibraryActions = ReturnType<typeof useLibraryActions>;
