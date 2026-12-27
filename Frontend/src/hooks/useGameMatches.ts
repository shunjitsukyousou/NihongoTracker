import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { searchMediaFn } from '../api/trackerApi';
import type { IGameFolder } from '../api/programsApi';
import type { GameTitle } from '../utils/findGames';

/** The time between two searches, because a folder can have hundreds of games. */
const PAUSE_MS = 1500;

/** The titles that the sources found for a folder, or null when no source answered. */
export type GameMatches = Record<string, GameTitle[] | null>;

/** Searches the titles of the games one after another. A folder without an entry still waits. */
export function useGameMatches(games: IGameFolder[]): GameMatches {
  const queryClient = useQueryClient();
  const [matches, setMatches] = useState<GameMatches>({});

  useEffect(() => {
    let isOver = false;
    const run = async () => {
      for (const { folder, query } of games) {
        if (isOver) return;
        const queryKey = ['programs', 'game-match', query];
        const isKnown = queryClient.getQueryData(queryKey) !== undefined;
        const found = await queryClient
          .fetchQuery({
            queryKey,
            queryFn: () => searchMediaFn({ type: 'vn', search: query, perPage: 5 }),
            staleTime: Infinity,
            retry: false,
          })
          .catch(() => null);
        if (isOver) return;
        setMatches((current) => ({ ...current, [folder]: found }));
        if (!isKnown) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
    };
    void run();
    return () => {
      isOver = true;
    };
  }, [games, queryClient]);

  return matches;
}
