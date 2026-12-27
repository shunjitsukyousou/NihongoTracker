import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { pickFolderFn, pickProgramFn, type IProgram, type IProgramInput } from '../api/programsApi';
import { getApiErrorMessage } from '../utils/apiError';

const EMPTY: IProgramInput = { path: '', folder: '', arguments: '', processName: '', track: true, chibipop: false };

/** The name of the file of a program, as the tracker compares it. */
export function programFileName(path: string) {
  return (path.split(/[\\/]/).pop() ?? '').toLowerCase();
}

/** The values of a program form. They start again each time the form opens. */
export function useProgramForm(open: boolean, program: IProgram | null | undefined) {
  const [form, setForm] = useState<IProgramInput>(EMPTY);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      program
        ? { path: program.path, folder: program.folder ?? '', arguments: program.arguments, processName: program.processName, track: program.track, chibipop: program.chibipop ?? false }
        : EMPTY
    );
  }, [open, program]);

  const setPath = (path: string, processName?: string) => {
    setForm((current) => ({
      ...current,
      path,
      // A new file usually means a new process name, unless the user typed another one.
      processName:
        processName ??
        (!current.processName || current.processName === programFileName(current.path)
          ? programFileName(path)
          : current.processName),
    }));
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

  const pickFolder = async () => {
    try {
      const folder = await pickFolderFn();
      if (folder) setForm((current) => ({ ...current, folder }));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  return { form, setForm, setPath, pick, picking, pickFolder };
}

export type ProgramForm = ReturnType<typeof useProgramForm>;
