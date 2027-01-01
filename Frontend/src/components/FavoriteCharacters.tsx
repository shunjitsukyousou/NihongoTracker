import { useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import {
  FavoriteCard,
  FavoritePopover,
  FavoriteTileEditor,
  FavoriteTileLink,
  TILE_GRID,
  type FavoriteTile,
} from './FavoriteTiles';
import QueryError from './ui/QueryError';
import Spinner from './ui/Spinner';
import { useFavoriteCharacters } from '../hooks/useFavoriteCharacters';
import type { IFavoriteCharacter } from '../types';
import { useTilePopover } from '../hooks/useTilePopover';
import { getMediaDisplayTitle, textLang, titleLang } from '../utils/mediaTitle';

const toTile = (character: IFavoriteCharacter, blurAdult: boolean): FavoriteTile => ({
  key: character.characterId,
  name: character.original ?? character.name,
  lang: textLang(character.original, character.media?.originalLanguage),
  image: character.image,
  blur: blurAdult && character.isAdultImage,
  note: character.note,
});

/** The characters that the owner pinned, beside the favorite titles of the profile. */
export default function FavoriteCharacters({ blurAdult, isPart }: { blurAdult: boolean; isPart?: boolean }) {
  const { query, arrange } = useFavoriteCharacters();
  /** Null while the owner does not edit. */
  const [draft, setDraft] = useState<IFavoriteCharacter[] | null>(null);
  const { popover, show, hide } = useTilePopover();
  const characters = query.data ?? [];
  const shown = characters.find((character) => character.characterId === popover?.key);
  const change = (edit: (draft: IFavoriteCharacter[]) => IFavoriteCharacter[]) =>
    setDraft((prev) => prev && edit(prev));

  return (
    <>
      <FavoriteCard
        title="Favorite characters"
        partTitle={isPart ? 'Characters' : undefined}
        isEditing={draft !== null}
        isSaving={arrange.isPending}
        onEdit={
          characters.length > 0
            ? () => {
                hide();
                setDraft(characters);
              }
            : undefined
        }
        onCancel={() => setDraft(null)}
        onSave={() =>
          arrange.mutate(
            (draft ?? []).map(({ characterId, note }) => ({ characterId, note: note?.trim() || undefined })),
            { onSuccess: () => setDraft(null) }
          )
        }
      >
        {query.isLoading && <Spinner />}
        {query.isError && <QueryError onRetry={() => query.refetch()} />}
        {query.data && characters.length === 0 && (
          <p className="text-base-content/70 text-sm">
            Open a character on the Characters page of a title to pin it here.
          </p>
        )}
        {draft ? (
          <FavoriteTileEditor
            tiles={draft.map((character) => toTile(character, blurAdult))}
            onMove={(from, to) => change((prev) => arrayMove(prev, from, to))}
            onRemove={(key) => change((prev) => prev.filter((character) => character.characterId !== key))}
            onNote={(key, note) =>
              change((prev) => prev.map((character) => (character.characterId === key ? { ...character, note } : character)))
            }
          />
        ) : (
          <div className={TILE_GRID}>
            {characters.map((character) => (
              <FavoriteTileLink
                key={character.characterId}
                tile={toTile(character, blurAdult)}
                to={`/${character.mediaType}/${character.mediaId}/characters?character=${character.characterId}`}
                onShow={show}
                onHide={hide}
              />
            ))}
          </div>
        )}
      </FavoriteCard>

      {!draft && popover && shown && (
        <FavoritePopover tile={toTile(shown, blurAdult)} rect={popover.rect} onClose={hide}>
          {shown.original && shown.original !== shown.name && (
            <p className="text-xs text-base-content/70 mt-0.5">{shown.name}</p>
          )}
          {shown.media && (
            <p className="text-xs text-base-content/70 mt-1.5" lang={titleLang(shown.media)}>
              {getMediaDisplayTitle(shown.media)}
            </p>
          )}
        </FavoritePopover>
      )}
    </>
  );
}
