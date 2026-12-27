import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCharactersFn, getVoicesFn } from '../../api/charactersApi';
import type { IMediaDocument, VnCharacterRole } from '../../types';
import { heardTitles } from '../../utils/voices';
import Modal from '../ui/Modal';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';
import CharacterAbout from './CharacterAbout';
import CharacterCard from './CharacterCard';
import CharacterVoices from './CharacterVoices';
import HeardIn from './HeardIn';

const GROUPS: Array<[VnCharacterRole, string]> = [
  ['primary', 'Main characters'],
  ['side', 'Side characters'],
  ['appears', 'Also appear'],
];

/** The characters of a title of AniList. */
export default function TitleCharacters({ media, blurAdult }: { media: IMediaDocument; blurAdult: boolean }) {
  const [params] = useSearchParams();
  const [selectedId, setSelectedId] = useState(params.get('character'));
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['characters', media.type, media.contentId],
    queryFn: () => getCharactersFn(media.type, media.contentId),
    staleTime: 60_000,
  });
  // One request to AniList gives both, so the voices wait for the characters. An error only hides them.
  const { data: voices } = useQuery({
    queryKey: ['voices', media.type, media.contentId],
    queryFn: () => getVoicesFn(media.type, media.contentId),
    enabled: data !== undefined && data.length > 0,
  });
  const selectedVoices = (selectedId && voices?.[selectedId]) || [];
  const selected = data?.find((character) => character.characterId === selectedId);

  if (isLoading) return <PageLoader />;
  return (
    <main className="container mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Characters</h1>
      {isError && <QueryError onRetry={() => refetch()} />}
      {data?.length === 0 && <p className="text-base-content/70">AniList has no characters for this title.</p>}
      <div className="flex flex-col gap-8">
        {GROUPS.map(([role, label]) => {
          const group = (data ?? []).filter((character) => character.role === role);
          if (group.length === 0) return null;
          return (
            <section key={role}>
              <h2 className="mb-3 text-lg font-semibold">{label}</h2>
              <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {group.map((character) => (
                  <li key={character.characterId}>
                    <CharacterCard
                      character={character}
                      language={media.originalLanguage}
                      blurAdult={blurAdult}
                      onOpen={() => setSelectedId(character.characterId)}
                    >
                      <HeardIn titles={heardTitles(voices?.[character.characterId], false)} />
                    </CharacterCard>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className="text-xs text-base-content/70">Character data from AniList.</p>
      </div>
      <Modal open={selected !== undefined} onClose={() => setSelectedId(null)} size="lg" title={selected?.name}>
        {selected && (
          <div className="flex flex-col gap-4">
            <CharacterAbout
              character={selected}
              title={{ type: media.type, mediaId: media.contentId, language: media.originalLanguage }}
              showSpoilers={false}
              blurAdult={blurAdult}
            />
            {selectedVoices.length > 0 && (
              <>
                <div className="divider my-0" />
                <CharacterVoices voices={selectedVoices} showSpoilers={false} blurAdult={blurAdult} />
              </>
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}
