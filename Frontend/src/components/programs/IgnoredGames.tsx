import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { getIgnoredGamesFn, setGameIgnoredFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';

/** The detected games that the user ignored. Nothing shows without one. */
export default function IgnoredGames() {
  const queryClient = useQueryClient();
  const { data: games = [] } = useQuery({ queryKey: ['programs', 'ignored'], queryFn: getIgnoredGamesFn });
  const restore = useMutation({
    mutationFn: (id: string) => setGameIgnoredFn(id, false),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['programs'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  if (games.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="ignored-games">
      <h2 id="ignored-games" className="text-lg font-semibold">Ignored games</h2>
      <ul className="space-y-2">
        {games.map((game) => (
          <li key={game._id} className="surface-muted flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium" title={game.title}>{game.title || game.process}</p>
              <p className="truncate text-xs text-base-content/70" title={game.path}>{game.process}</p>
            </div>
            <Button
              size="sm"
              loading={restore.isPending && restore.variables === game._id}
              aria-label={`Stop ignoring ${game.title || game.process}`}
              onClick={() => restore.mutate(game._id)}
            >
              Stop ignoring
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
