import { useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { ArrowDown, ArrowUp, NotebookPen, X } from 'lucide-react';
import { useFavoriteMakers } from '../../hooks/useFavoriteMakers';
import type { IFavoriteMaker } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';
import { isStudio, makerRoles } from '../../utils/makers';
import { textLang } from '../../utils/mediaTitle';
import { FavoriteCard, NoteModal } from '../FavoriteTiles';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import Spinner from '../ui/Spinner';
import MakerLink from './MakerLink';

const PARTS = {
  people: { title: 'Favorite people', partTitle: 'People' },
  studios: { title: 'Favorite studios', partTitle: 'Studios' },
};

const nameOf = (maker: IFavoriteMaker) => maker.original ?? maker.name;
const langOf = (maker: IFavoriteMaker) => textLang(nameOf(maker), maker.titles[0]?.originalLanguage);

/** The favorite people or studios of the owner, each with a few covers. Studios show only when there are some. */
export default function FavoriteMakers({ part, blurAdult, isPart }: { part: keyof typeof PARTS; blurAdult: boolean; isPart?: boolean }) {
  const { query, arrange } = useFavoriteMakers();
  /** Null while the owner does not edit. */
  const [draft, setDraft] = useState<IFavoriteMaker[] | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const all = query.data ?? [];
  const makers = all.filter((maker) => isStudio(maker.makerId) === (part === 'studios'));
  const noted = draft?.find((maker) => maker.makerId === noteId);
  if (part === 'studios' && makers.length === 0) return null;

  const save = (kept: IFavoriteMaker[]) => {
    const others = all.filter((maker) => !makers.includes(maker));
    const changed = [...kept, ...others].map(({ makerId, note }) => ({ makerId, note: note?.trim() || undefined }));
    arrange.mutate(changed, { onSuccess: () => setDraft(null) });
  };
  const { title, partTitle } = PARTS[part];
  return (
    <>
      <FavoriteCard
        title={title}
        partTitle={isPart ? partTitle : undefined}
        isEditing={draft !== null}
        isSaving={arrange.isPending}
        onEdit={makers.length > 0 ? () => setDraft(makers) : undefined}
        onCancel={() => setDraft(null)}
        onSave={() => save(draft ?? [])}
      >
        {query.isLoading && <Spinner />}
        {query.isError && <QueryError onRetry={() => query.refetch()} />}
        {query.data && makers.length === 0 && (
          <p className="text-sm text-base-content/70">Point at a name on the page of a title to add that person here.</p>
        )}
        {draft ? (
          <ul className="space-y-1">
            {draft.map((maker, index) => (
              <EditRow
                key={maker.makerId}
                maker={maker}
                onMove={(step) => setDraft(arrayMove(draft, index, Math.min(Math.max(index + step, 0), draft.length - 1)))}
                onNote={() => setNoteId(maker.makerId)}
                onRemove={() => setDraft(draft.filter((other) => other !== maker))}
              />
            ))}
          </ul>
        ) : (
          <ul className="-mx-2">
            {makers.map((maker) => (
              <li key={maker.makerId}>
                <MakerLink
                  makerId={maker.makerId}
                  name={nameOf(maker)}
                  favorite={maker}
                  className="flex items-center gap-3 rounded-field px-2 py-1.5 hover:bg-base-200"
                >
                  <Name maker={maker} />
                  <Covers maker={maker} blurAdult={blurAdult} />
                </MakerLink>
              </li>
            ))}
          </ul>
        )}
      </FavoriteCard>
      {noted && (
        <NoteModal
          tile={{ key: noted.makerId, name: nameOf(noted), lang: langOf(noted), blur: false, note: noted.note }}
          onClose={() => setNoteId(null)}
          onSave={(note) => setDraft((prev) => prev && prev.map((maker) => (maker.makerId === noted.makerId ? { ...maker, note } : maker)))}
        />
      )}
    </>
  );
}

function Name({ maker }: { maker: IFavoriteMaker }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block font-medium break-words" lang={langOf(maker)}>{nameOf(maker)}</span>
      <span className="block text-xs text-base-content/70">{makerRoles(maker)}</span>
    </span>
  );
}

function Covers({ maker, blurAdult }: { maker: IFavoriteMaker; blurAdult: boolean }) {
  return (
    <span className="flex shrink-0 gap-1">
      {maker.titles.map((title) => {
        const image = title.contentImage || title.coverImage;
        return (
          <span key={`${title.type}:${title.contentId}`} className="aspect-2/3 w-10 overflow-hidden rounded-sm bg-base-300">
            {image && (
              <img src={image} alt="" loading="lazy" className={`size-full object-cover ${blurAdult && hasAdultCover(title) ? 'blur-xs' : ''}`} />
            )}
          </span>
        );
      })}
    </span>
  );
}

function EditRow({ maker, onMove, onNote, onRemove }: {
  maker: IFavoriteMaker;
  onMove: (step: number) => void;
  onNote: () => void;
  onRemove: () => void;
}) {
  const name = nameOf(maker);
  const shared = { size: 'sm', shape: 'square', appearance: 'ghost' } as const;
  return (
    <li className="flex items-center gap-1">
      <Name maker={maker} />
      <Button {...shared} aria-label={`Move ${name} up`} onClick={() => onMove(-1)}>
        <ArrowUp className="size-4" />
      </Button>
      <Button {...shared} aria-label={`Move ${name} down`} onClick={() => onMove(1)}>
        <ArrowDown className="size-4" />
      </Button>
      <Button {...shared} aria-label={`Edit the note of ${name}`} onClick={onNote}>
        <NotebookPen className={maker.note ? 'size-4 text-primary' : 'size-4'} />
      </Button>
      <Button {...shared} aria-label={`Remove ${name}`} onClick={onRemove}>
        <X className="size-4" />
      </Button>
    </li>
  );
}
