import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { ArrowLeft, FolderOpen, FolderSearch } from 'lucide-react';
import {
  getGameFoldersFn, pickFolderFn, saveCustomProgramFn, saveProgramFn, setGamesFolderFn, type IGameFolder,
} from '../api/programsApi';
import GameFolderRow from '../components/programs/GameFolderRow';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { useGameMatches } from '../hooks/useGameMatches';
import { useLibrary } from '../hooks/useLibrary';
import { programFileName } from '../hooks/useProgramForm';
import { getApiErrorMessage } from '../utils/apiError';
import { firstChoice, repeatedTitles, titleKey, type GameChoice } from '../utils/findGames';
import { plural } from '../utils/plural';

const NO_GAMES: IGameFolder[] = [];

/** Finds the games in one folder and links many of them at once. */
export default function FindGamesScreen() {
  const queryClient = useQueryClient();
  const { status, library } = useLibrary();
  const [changes, setChanges] = useState<Record<string, Partial<GameChoice>>>({});

  const found = useQuery({ queryKey: ['programs', 'games'], queryFn: getGameFoldersFn, enabled: Boolean(status), staleTime: Infinity });

  const games = found.data?.games ?? NO_GAMES;
  const open = useMemo(() => games.filter((game) => !game.linked), [games]);
  const matches = useGameMatches(open);
  const linked = useMemo(() => new Set((library.data ?? []).filter(({ program }) => program).map(({ _id }) => _id)), [library.data]);
  const known = new Set(library.data?.map(({ _id }) => _id));

  const rows = open.map((game) => {
    const isWaiting = !(game.folder in matches);
    const choice = { ...firstChoice(game, matches[game.folder] ?? [], linked), ...changes[game.folder] };
    return { game, choice, isWaiting };
  });
  const chosen = rows.filter(({ choice }) => choice.isOn);
  const repeated = repeatedTitles(chosen.map(({ choice }) => choice));

  const link = useMutation({
    mutationFn: async () => {
      let count = 0;
      const failed: string[] = [];
      for (const { game, choice } of chosen) {
        const input = { path: choice.program, arguments: '', processName: programFileName(choice.program), track: true };
        try {
          // The time of a game that the app detected before moves to its program.
          if (choice.name !== null) await saveCustomProgramFn({ ...input, name: choice.name, logType: 'vn' }, choice.program);
          else await saveProgramFn(choice.title!, input, choice.program);
          count += 1;
        } catch (error) {
          failed.push(`${game.name}: ${getApiErrorMessage(error)}`);
        }
      }
      return { count, failed };
    },
    onSuccess: ({ count, failed }) => {
      if (count > 0) toast.success(`${count} ${plural(count, 'game', 'games')} linked`);
      failed.forEach((text) => toast.error(text));
    },
    onSettled: () =>
      Promise.all(['games', 'library', 'detected'].map((key) => queryClient.invalidateQueries({ queryKey: ['programs', key] }))),
  });

  const submit = () => {
    const empty = chosen.find(({ choice }) => (choice.name === null ? !choice.title : !choice.name.trim()));
    if (chosen.length === 0) toast.error('Choose at least one game.');
    else if (empty) toast.error(`Choose a title or enter a name for ${empty.game.name}.`);
    else if (repeated.size > 0) toast.error('Two of the chosen games have the same title. Turn one off or change its title.');
    else link.mutate();
  };

  if (!status || found.isPending || library.isPending) return <PageLoader />;
  const error = found.error ?? library.error;

  return (
    <PageContainer width="lg" className="space-y-6">
      <Link to="/library" className="btn btn-ghost btn-sm">
        <ArrowLeft className="size-4" />
        Library
      </Link>
      <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
        <FolderSearch className="size-7 text-primary" />
        Find my games
      </h1>
      {error ? (
        <QueryError error={error} onRetry={() => void Promise.all([found.refetch(), library.refetch()])} />
      ) : (
        <>
          <FolderForm key={found.data?.folder} folder={found.data?.folder ?? ''} canPick={status.canPick} />
          {found.data?.folder && !found.data.exists && (
            <p className="text-sm text-error" role="alert">This folder is not there now. Connect its drive or choose another folder.</p>
          )}
          {found.data?.exists && (
            <p className="text-sm text-base-content/70">
              {`${games.length} ${plural(games.length, 'game', 'games')} found, ${games.length - open.length} already linked.`}
            </p>
          )}
          {rows.length > 0 && (
            <>
              <ul className="space-y-3">
                {rows.map(({ game, choice, isWaiting }) => (
                  <GameFolderRow
                    key={game.folder}
                    game={game}
                    choice={choice}
                    isWaiting={isWaiting && choice.title === null}
                    hasProgram={choice.name === null && choice.title !== null && linked.has(titleKey(choice.title))}
                    isInLibrary={choice.name === null && choice.title !== null && known.has(titleKey(choice.title))}
                    isRepeated={choice.isOn && choice.title !== null && repeated.has(titleKey(choice.title))}
                    onChange={(change) =>
                      setChanges((current) => ({ ...current, [game.folder]: { ...current[game.folder], ...change } }))
                    }
                  />
                ))}
              </ul>
              <div className="surface sticky bottom-4 flex items-center justify-between gap-3 p-4">
                <span className="text-sm">{`${chosen.length} chosen`}</span>
                <Button variant="primary" loading={link.isPending} onClick={submit}>
                  Link the chosen games
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}

function FolderForm({ folder, canPick }: { folder: string; canPick: boolean }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(folder);

  const save = useMutation({
    mutationFn: setGamesFolderFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['programs', 'games'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const pick = useMutation({
    mutationFn: pickFolderFn,
    onSuccess: (path) => {
      if (!path) return;
      setText(path);
      save.mutate(path);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(text);
  };

  return (
    <form onSubmit={submit}>
      <Field label="Folder with your games">
        {(id) => (
          <div className="join w-full">
            <input
              id={id}
              className="input join-item w-full focus:input-primary"
              value={text}
              placeholder={'D:\\Games'}
              spellCheck={false}
              onChange={(event) => setText(event.target.value)}
            />
            {canPick && (
              <Button className="join-item" appearance="outline" loading={pick.isPending} onClick={() => pick.mutate()}>
                <FolderOpen className="size-4" />
                Browse
              </Button>
            )}
            <Button className="join-item" type="submit" variant="primary" loading={save.isPending}>
              Look for games
            </Button>
          </div>
        )}
      </Field>
    </form>
  );
}
