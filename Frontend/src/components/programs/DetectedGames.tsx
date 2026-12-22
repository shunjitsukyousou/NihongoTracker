import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Gamepad2 } from 'lucide-react';
import Button from '../ui/Button';
import TitleSearch from './TitleSearch';
import type { SearchResultType } from '../../types';
import {
  getDetectedGamesFn,
  saveCustomProgramFn,
  saveProgramFn,
  type IDetectedGame,
  type IProgram,
} from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';

type Mode = 'title' | 'custom';

function duration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

function DetectedGame({ game }: { game: IDetectedGame }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('title');
  const [name, setName] = useState(game.query || game.title);
  const input = { path: game.path, arguments: '', processName: game.process.toLowerCase(), track: true };

  const linked = (program: IProgram) => {
    toast.success(`${program.media.title.contentTitleNative} linked. Its play time continues.`);
    void queryClient.invalidateQueries({ queryKey: ['programs'] });
  };

  const link = useMutation({
    mutationFn: (media: SearchResultType) => saveProgramFn(media, input, game._id),
    onSuccess: linked,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const saveCustom = useMutation({
    mutationFn: () =>
      saveCustomProgramFn({ ...input, name, logType: game.engine === 'Emulator' ? 'game' : 'vn' }, undefined, game._id),
    onSuccess: linked,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const submitCustom = (event: FormEvent) => {
    event.preventDefault();
    saveCustom.mutate();
  };

  return (
    <li className="surface-muted space-y-3 p-4">
      <div className="min-w-0">
        <p className="truncate font-medium" title={game.title}>{game.title || game.process}</p>
        <p className="truncate text-xs text-base-content/70" title={game.path}>
          {game.process}
          {game.engine ? ` · ${game.engine}` : ''}
          {' · '}
          {`${duration(game.seconds)} played`}
        </p>
      </div>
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
        <TitleSearch
          query={game.query}
          initialType={game.engine === 'Emulator' ? 'game' : 'vn'}
          disabled={link.isPending}
          onPick={(media) => link.mutate(media)}
        />
      ) : (
        <form className="flex flex-wrap gap-2" onSubmit={submitCustom}>
          <input
            className="input input-sm min-w-48 flex-1 focus:input-primary"
            value={name}
            maxLength={200}
            aria-label="Name"
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" size="sm" variant="primary" loading={saveCustom.isPending}>
            Save with this name
          </Button>
        </form>
      )}
    </li>
  );
}

/** Games that had the focus but have no linked program. One confirmation links them. */
export default function DetectedGames() {
  const status = useProgramStatus();
  const detected = useQuery({
    queryKey: ['programs', 'detected'],
    queryFn: getDetectedGamesFn,
    enabled: Boolean(status?.tracking),
    refetchInterval: 15_000,
    meta: { persist: false },
  });

  const games = detected.data ?? [];
  if (!status?.tracking || games.length === 0) return null;

  return (
    <section className="card surface border-primary/40">
      <div className="card-body gap-3">
        <h2 className="card-title text-base">
          <Gamepad2 className="size-5 text-primary" />
          New game detected
        </h2>
        <ul className="space-y-3">
          {games.map((game) => <DetectedGame key={game._id} game={game} />)}
        </ul>
      </div>
    </section>
  );
}
