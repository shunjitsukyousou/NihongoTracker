import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { changeNotebookFn, getNotebookFn, type INotebook, type NotebookChange } from '../api/notesApi';
import { getApiErrorMessage } from '../utils/apiError';
import type { Notebook } from '../utils/notebooks';

export const notebookKey = (notebook: Notebook | undefined) => ['notes', 'notebook', notebook];

/** The switch, the categories, the connected titles, and the note for the next log of a title. */
export function useNotebook(notebook: Notebook | undefined) {
  return useQuery({
    queryKey: notebookKey(notebook),
    queryFn: () => getNotebookFn(notebook!),
    enabled: !!notebook,
    meta: { silentError: true },
  });
}

/** Changes a notebook. The mentions of all texts can change their colors with it. */
export function useNotebookChange(notebook: Notebook) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: NotebookChange) => changeNotebookFn(notebook, change),
    onSuccess: (saved: INotebook) => {
      queryClient.setQueryData(notebookKey(notebook), saved);
      return queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
}
