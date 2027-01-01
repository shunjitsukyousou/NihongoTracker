import { useQuery } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { suggestSavesFn } from '../../api/gameSavesApi';
import type { IProgramInput } from '../../api/programsApi';
import { programFileName, type ProgramForm } from '../../hooks/useProgramForm';
import Button from '../ui/Button';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import Field from '../ui/Field';
import FilesField from './FilesField';
import FolderField from './FolderField';
import ProgramFileInput from './ProgramFileInput';

export function ProgramPathField({ program, canPick }: { program: ProgramForm; canPick: boolean }) {
  return (
    <Field label="Program or link" required>
      {(id) => (
        <div className="join w-full">
          <input
            id={id}
            className="input join-item w-full focus:input-primary"
            value={program.form.path}
            placeholder={'C:\\Games\\Title\\game.exe'}
            spellCheck={false}
            onChange={(event) => program.setPath(event.target.value)}
          />
          {canPick && (
            <Button className="join-item" appearance="outline" loading={program.picking} onClick={() => void program.pick()}>
              <FolderOpen className="size-4" />
              Browse
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}

/** The folder to count and to open, and the places of the saves. */
export function ProgramFolderFields({ program, canPick, title }: { program: ProgramForm; canPick: boolean; title: string }) {
  const { form, setForm } = program;
  const suggested = useQuery({
    queryKey: ['programs', 'suggest-saves', form.path, title],
    queryFn: () => suggestSavesFn(form.path, title),
    // A path that the owner still types has no file yet.
    enabled: !form.savesFolder && /\.\w{2,4}$|:\/\/./.test(form.path),
  });
  return (
    <>
      <FolderField
        label="Folder of the game"
        hint="Empty means the folder of the program."
        value={form.folder ?? ''}
        canPick={canPick}
        onChange={(folder) => setForm({ ...form, folder })}
      />
      <FolderField
        label="Folder of the saves"
        hint="The app copies the saves each time the game closes, and keeps the last 10 copies."
        value={form.savesFolder ?? ''}
        canPick={canPick}
        onChange={(savesFolder) => setForm({ ...form, savesFolder })}
      />
      {!form.savesFolder && suggested.data && suggested.data.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-base-content/70">Found on this computer:</p>
          {suggested.data.map((folder) => (
            <Button key={folder} size="sm" appearance="ghost" block className="justify-start" onClick={() => setForm({ ...form, savesFolder: folder })}>
              <span className="truncate" title={folder}>{folder}</span>
            </Button>
          ))}
        </div>
      )}
      <FilesField
        label="Files of the saves"
        hint="For a game without a folder of its own for the saves. One full path on each line."
        value={form.savesFiles ?? []}
        canPick={canPick}
        onChange={(savesFiles) => setForm({ ...form, savesFiles })}
      />
    </>
  );
}

/** The arguments of a program and, on a computer that can track, how to track it. */
export function ProgramOptionFields({ program, tracking }: { program: ProgramForm; tracking: boolean }) {
  const { form, setForm } = program;
  const status = useProgramStatus();
  const change = (values: Partial<IProgramInput>) => setForm({ ...form, ...values });

  return (
    <>
      <Field label="Arguments">
        {(id) => (
          <input
            id={id}
            className="input w-full focus:input-primary"
            value={form.arguments}
            spellCheck={false}
            onChange={(event) => change({ arguments: event.target.value })}
          />
        )}
      </Field>
      <label className="flex items-center gap-3 py-2">
        <input
          type="checkbox"
          className="toggle toggle-primary"
          checked={form.meikipop ?? false}
          onChange={(event) => change({ meikipop: event.target.checked })}
        />
        <span className="text-sm">Start meikipop too</span>
      </label>
      {form.meikipop && status && !status.meikipop && (
        <Field label="Path of meikipop" hint="For all programs. You can change it in the settings of this computer." required>
          {(id) => (
            <ProgramFileInput
              id={id}
              value={form.meikipopPath ?? ''}
              placeholder={'C:\\Programs\\meikipop\\meikipop.exe'}
              canPick={status.canPick}
              onChange={(meikipopPath) => change({ meikipopPath })}
            />
          )}
        </Field>
      )}
      {tracking && (
        <>
          <label className="flex items-center gap-3 py-2">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={form.track}
              onChange={(event) => change({ track: event.target.checked })}
            />
            <span className="text-sm">Track the time when this program has the focus</span>
          </label>
          {form.track && (
            <Field label="Program to track" hint="The file name of the window to track, such as game.exe. A launcher or a link starts another program, so enter that one.">
              {(id) => (
                <input
                  id={id}
                  className="input w-full focus:input-primary"
                  value={form.processName}
                  placeholder={programFileName(form.path) || 'game.exe'}
                  spellCheck={false}
                  onChange={(event) => change({ processName: event.target.value })}
                />
              )}
            </Field>
          )}
        </>
      )}
    </>
  );
}
