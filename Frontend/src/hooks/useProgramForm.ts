import { useState } from 'react';
import { toast } from 'react-toastify';
import { pickProgramFn, type IProgram, type IProgramInput } from '../api/programsApi';
import { getApiErrorMessage } from '../utils/apiError';

const EMPTY: IProgramInput = { path: '', folder: '', savesFolder: '', savesFiles: [], arguments: '', processName: '', track: true };

/** The name of the file of a program, as the tracker compares it. */
export function programFileName(path: string) {
  return (path.split(/[\\/]/).pop() ?? '').toLowerCase();
}

/** The fields of a program, as a form and a request have them. */
export function programInput(program: IProgram | null | undefined): IProgramInput {
  if (!program) return EMPTY;
  const { path, folder, savesFolder, savesFiles = [], arguments: words, processName, track } = program;
  return { path, folder: folder ?? '', savesFolder: savesFolder ?? '', savesFiles, arguments: words, processName, track };
}

/** The same program at another path. */
export function withPath(input: IProgramInput, path: string, processName?: string): IProgramInput {
  // A new file usually means a new process name, unless the user typed another one.
  const isOwnName = input.processName && input.processName !== programFileName(input.path);
  return { ...input, path, processName: processName ?? (isOwnName ? input.processName : programFileName(path)) };
}

/** The values of a program form. */
export function useProgramForm(program: IProgram | null | undefined) {
  const [form, setForm] = useState<IProgramInput>(() => programInput(program));
  const [picking, setPicking] = useState(false);

  const setPath = (path: string, processName?: string) => setForm((current) => withPath(current, path, processName));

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

  return { form, setForm, setPath, pick, picking };
}

export type ProgramForm = ReturnType<typeof useProgramForm>;
