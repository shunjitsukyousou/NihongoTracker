import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { arrayMove } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { updateFavoritesFn, IFavoriteInput } from '../api/trackerApi';
import { IFavoriteEntry, MediaListMediaType, SearchResultType } from '../types';
import FavoritePickerModal from './FavoritePickerModal';
import {
  FavoriteCard,
  FavoritePopover,
  FavoriteTileEditor,
  FavoriteTileLink,
  type FavoriteTile,
} from './FavoriteTiles';
import { useTilePopover } from '../hooks/useTilePopover';
import { hasAdultCover } from '../utils/adultCover';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

const MAX_FAVORITES = 50;

// Display order + labels for the grouped view.
const TYPE_ORDER: MediaListMediaType[] = [
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'video',
  'movie',
  'tv show',
  'book',
  'reading',
];

/** Module scope: key names, never text. */
function favoriteKey(fav: { mediaType: string; mediaId: string }) {
  return `${fav.mediaType}:${fav.mediaId}`;
}

function shouldBlurCover(media: IFavoriteEntry['media'], blurAdult: boolean) {
  if (!media || !blurAdult) return false;
  return hasAdultCover(media);
}

const toTile = (fav: IFavoriteEntry, blurAdult: boolean): FavoriteTile => ({
  key: favoriteKey(fav),
  name: getMediaDisplayTitle(fav.media),
  lang: titleLang(fav.media),
  image: fav.media?.contentImage || fav.media?.coverImage,
  blur: shouldBlurCover(fav.media, blurAdult),
  note: fav.note,
});

function FavoriteMedia({
  favorites,
  username,
  blurAdult,
}: {
  favorites: IFavoriteEntry[];
  username: string;
  blurAdult: boolean;
}) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<IFavoriteEntry[]>(favorites);
  const [pickerOpen, setPickerOpen] = useState(false);
  const { popover, show, hide } = useTilePopover();

  // Keep draft in sync when server data changes and we are not editing.
  useEffect(() => {
    if (!isEditing) setDraft(favorites);
  }, [favorites, isEditing]);

  const save = useMutation({
    mutationFn: (entries: IFavoriteInput[]) => updateFavoritesFn(entries),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', username] });
      setIsEditing(false);
      toast.success('Favorites updated');
    },
    onError: () => toast.error('Could not update favorites'),
  });

  const groups = useMemo(() => {
    return TYPE_ORDER.map((type) => ({
      type,
      items: [...favorites]
        .filter((fav) => fav.mediaType === type)
        .sort((a, b) => a.order - b.order),
    })).filter((group) => group.items.length > 0);
  }, [favorites]);

  function handleAdd(media: SearchResultType) {
    setDraft((prev) => {
      const key = `${media.type}:${media.contentId}`;
      if (prev.some((f) => favoriteKey(f) === key)) return prev;
      const entry: IFavoriteEntry = {
        mediaId: media.contentId,
        mediaType: media.type as MediaListMediaType,
        note: undefined,
        order: prev.length,
        media,
      };
      return [...prev, entry];
    });
  }

  function handleSave() {
    const entries: IFavoriteInput[] = draft.map((fav, index) => ({
      mediaId: fav.mediaId,
      mediaType: fav.mediaType,
      note: fav.note?.trim() ? fav.note.trim() : undefined,
      order: index,
    }));
    save.mutate(entries);
  }

  const shown = favorites.find((fav) => favoriteKey(fav) === popover?.key);

  return (
    <>
      <FavoriteCard
        title="Favorites"
        isEditing={isEditing}
        isSaving={save.isPending}
        onEdit={() => {
          hide();
          setIsEditing(true);
        }}
        onCancel={() => {
          setDraft(favorites);
          setIsEditing(false);
        }}
        onSave={handleSave}
      >
        {isEditing ? (
          <>
            <FavoriteTileEditor
              tiles={draft.map((fav) => toTile(fav, blurAdult))}
              onMove={(from, to) => setDraft((prev) => arrayMove(prev, from, to))}
              onRemove={(key) => setDraft((prev) => prev.filter((fav) => favoriteKey(fav) !== key))}
              onNote={(key, note) =>
                setDraft((prev) => prev.map((fav) => (favoriteKey(fav) === key ? { ...fav, note } : fav)))
              }
            >
              {draft.length < MAX_FAVORITES && (
                <button
                  type="button"
                  className="w-24 shrink-0 aspect-[3/4] rounded-lg border-2 border-dashed border-base-300 flex flex-col items-center justify-center gap-1 text-base-content/70 hover:border-primary hover:text-primary transition-colors"
                  onClick={() => setPickerOpen(true)}
                >
                  <Plus className="w-6 h-6" />
                  <span className="text-xs">
                    Add
                  </span>
                </button>
              )}
            </FavoriteTileEditor>
            <p className="text-xs text-base-content/70 mt-2">
              {`${draft.length}/${MAX_FAVORITES} · drag to reorder, tap the note icon to add a note.`}
            </p>
          </>
        ) : favorites.length === 0 ? (
          <p className="text-base-content/70 text-sm">
            Add your favorite media to feature them here.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.type}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-base-content/70 mb-2">
                  {MEDIA_TYPE_LABELS[group.type]}
                </h3>
                <div className="flex flex-wrap gap-3">
                  {group.items.map((fav) => (
                    <FavoriteTileLink
                      key={favoriteKey(fav)}
                      tile={toTile(fav, blurAdult)}
                      to={fav.media ? `/${fav.media.type}/${fav.media.contentId}` : undefined}
                      onShow={show}
                      onHide={hide}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </FavoriteCard>

      <FavoritePickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAdd}
        existingKeys={new Set(draft.map((f) => favoriteKey(f)))}
      />

      {!isEditing && popover && shown && (
        <FavoritePopover tile={toTile(shown, blurAdult)} rect={popover.rect} onClose={hide}>
          <TitleInfo media={shown.media} />
        </FavoritePopover>
      )}
    </>
  );
}

function TitleInfo({ media }: { media: IFavoriteEntry['media'] }) {
  if (!media) return null;
  const english = media.title.contentTitleEnglish;
  return (
    <>
      {english && english !== getMediaDisplayTitle(media) && (
        <p className="text-xs text-base-content/70 mt-0.5">{english}</p>
      )}
      <span className="badge badge-ghost badge-sm mt-2">{MEDIA_TYPE_LABELS[media.type] ?? media.type}</span>
      {media.genres && media.genres.length > 0 && (
        <p className="text-xs text-base-content/70 mt-1.5">{media.genres.slice(0, 3).join(' · ')}</p>
      )}
    </>
  );
}

export default FavoriteMedia;
