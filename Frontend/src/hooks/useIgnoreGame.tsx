import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { setGameIgnoredFn, type IDetectedGame } from '../api/programsApi';
import { getApiErrorMessage } from '../utils/apiError';

/** The time to press Undo. */
const UNDO_MS = 8000;

/** Hides a detected game for good. The message has a button that shows it again. */
export function useIgnoreGame() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['programs'] });

  const undo = async (id: string) => {
    try {
      await setGameIgnoredFn(id, false);
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  return useMutation({
    mutationFn: (game: IDetectedGame) => setGameIgnoredFn(game._id, true),
    onSuccess: (_, game) => {
      toast.success(
        <span className="flex flex-wrap items-center gap-x-3">
          <span>{game.title || game.process} ignored</span>
          <button type="button" className="link font-semibold" onClick={() => void undo(game._id)}>
            Undo
          </button>
        </span>,
        { autoClose: UNDO_MS },
      );
      return refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
}
