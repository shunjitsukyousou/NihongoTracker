import { useState } from 'react';
import type { IGameFolder } from '../../api/programsApi';
import { useUserDataStore } from '../../store/userData';
import { hasAdultCover } from '../../utils/adultCover';
import { pathInFolder, type GameChoice } from '../../utils/findGames';
import { titleLang } from '../../utils/mediaTitle';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import Spinner from '../ui/Spinner';
import TitleSearch from './TitleSearch';

interface GameFolderRowProps {
  game: IGameFolder;
  choice: GameChoice;
  isWaiting: boolean;
  /** The chosen title has a program already. */
  hasProgram: boolean;
  /** Another chosen folder has the same title. */
  isRepeated: boolean;
  onChange: (change: Partial<GameChoice>) => void;
}

/** One folder with the title and the program that the app would link. */
export default function GameFolderRow({ game, choice, isWaiting, hasProgram, isRepeated, onChange }: GameFolderRowProps) {
  const [searching, setSearching] = useState(false);
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);
  const { title, name, program } = choice;
  const isCustom = name !== null;

  return (
    <li className="card surface">
      <div className="card-body gap-3 p-4">
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            className="checkbox checkbox-primary"
            aria-label={`Link ${game.name}`}
            checked={choice.isOn}
            onChange={(event) => onChange({ isOn: event.target.checked })}
          />
          {!isCustom && title?.contentImage ? (
            <img
              src={title.contentImage}
              alt=""
              loading="lazy"
              className={`h-16 w-12 shrink-0 rounded-box object-cover ${blurAdult && hasAdultCover(title) ? 'blur-sm' : ''}`}
            />
          ) : (
            <div className="h-16 w-12 shrink-0 rounded-box bg-base-300" />
          )}
          <div className="min-w-0 flex-1">
            {isCustom ? (
              <input
                className="input input-sm w-full focus:input-primary"
                aria-label={`Name for ${game.name}`}
                value={name}
                maxLength={200}
                onChange={(event) => onChange({ name: event.target.value })}
              />
            ) : isWaiting ? (
              <p className="flex items-center gap-2 text-sm text-base-content/70"><Spinner size="xs" />Waiting for the search</p>
            ) : title ? (
              <p className="truncate font-semibold" lang={titleLang(title)}>{title.title.contentTitleNative}</p>
            ) : (
              <p className="text-sm text-base-content/70">No title found</p>
            )}
            <p className="truncate text-xs text-base-content/70" title={game.folder}>{game.name}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            <Button size="sm" appearance="outline" aria-expanded={searching} onClick={() => {
              setSearching(!searching);
              onChange({ name: null });
            }}>
              {title ? 'Change title' : 'Choose title'}
            </Button>
            {!isCustom && (
              <Button size="sm" appearance="ghost" onClick={() => {
                setSearching(false);
                onChange({ name: game.query, isOn: true });
              }}>
                Custom name
              </Button>
            )}
          </div>
        </div>
        {hasProgram && <p className="text-sm text-warning">This title has a program already. Linking this one replaces it.</p>}
        {isRepeated && !isCustom && <p className="text-sm text-error">Another chosen game has the same title.</p>}
        {game.programs.length > 1 ? (
          <DropdownSelect
            className="select select-sm w-full"
            aria-label={`Program of ${game.name}`}
            value={program}
            onChange={(event) => onChange({ program: event.target.value })}
          >
            {game.programs.map((path) => (
              <option key={path} value={path}>{pathInFolder(game.folder, path)}</option>
            ))}
          </DropdownSelect>
        ) : (
          <p className="truncate text-xs text-base-content/70">{pathInFolder(game.folder, program)}</p>
        )}
        {searching && (
          <TitleSearch
            query={game.query}
            onPick={(picked) => {
              onChange({ title: picked, name: null, isOn: true });
              setSearching(false);
            }}
          />
        )}
      </div>
    </li>
  );
}
