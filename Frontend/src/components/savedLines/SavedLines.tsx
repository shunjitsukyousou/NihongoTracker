import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Pencil, Plus, Quote, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { gamePictureUrl } from '../../api/gamePicturesApi';
import { deleteSavedLineFn, getSavedLinesFn, type ISavedLine } from '../../api/savedLinesApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { isAdultWork } from '../../hooks/useGamePictures';
import type { IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { textLang } from '../../utils/mediaTitle';
import NoteText from '../notes/NoteText';
import ActionMenu from '../ui/ActionMenu';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import SavedLineModal from './SavedLineModal';

/** The number of lines before the owner asks for all. */
const FIRST = 5;

/** The lines that the owner saved on a title. */
export default function SavedLines({ media, blurAdult }: { media: IMediaDocument; blurAdult: boolean }) {
  const queryClient = useQueryClient();
  const { formatDate } = useDateFormatting();
  /** Null adds a line, and undefined shows no form. */
  const [editing, setEditing] = useState<ISavedLine | null>();
  const [showsAll, setShowsAll] = useState(false);
  const [shown, setShown] = useState<string[]>([]);
  const queryKey = ['savedLines', media.type, media.contentId];
  const lines = useQuery({ queryKey, queryFn: () => getSavedLinesFn(media.type, media.contentId) });
  const remove = useMutation({
    mutationFn: deleteSavedLineFn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmRemove = async (line: ISavedLine) => {
    if (await confirmDialog('Delete this line? Its picture stays on the title.', { destructive: true, confirmLabel: 'Delete' })) {
      remove.mutate(line._id);
    }
  };
  const all = lines.data ?? [];

  return (
    <section className="card surface" aria-labelledby="saved-lines">
      <div className="card-body">
        <div className="flex items-center justify-between gap-2">
          <h2 id="saved-lines" className="card-title text-xl">
            <Quote className="size-5" />
            Saved lines
          </h2>
          <Button size="sm" onClick={() => setEditing(null)}>
            <Plus className="size-4" />
            Save a line
          </Button>
        </div>
        {lines.isError && <QueryError error={lines.error} onRetry={() => void lines.refetch()} />}
        {all.length > 0 && (
          <ul className="mt-2 space-y-3">
            {all.slice(0, showsAll ? undefined : FIRST).map((line) => {
              const isBlurred = blurAdult && isAdultWork(media) && !shown.includes(line._id);
              return (
                <li key={line._id} className="surface-muted flex items-start gap-3 p-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-lg wrap-anywhere whitespace-pre-line" lang={textLang(line.text, line.language ?? media.originalLanguage)}>
                      {line.text}
                    </p>
                    {line.note && <NoteText text={line.note} isStem={false} />}
                    {line.picture && (
                      <button
                        type="button"
                        className="relative block max-w-md overflow-hidden rounded-box"
                        aria-label={isBlurred ? 'Show the picture' : 'Picture of this line'}
                        disabled={!isBlurred}
                        onClick={() => setShown((current) => [...current, line._id])}
                      >
                        <img
                          src={gamePictureUrl(media.type, media.contentId, line.picture)}
                          alt=""
                          loading="lazy"
                          className={isBlurred ? 'w-full scale-110 blur-md' : 'w-full'}
                        />
                        {isBlurred && (
                          <span className="absolute inset-0 flex items-center justify-center text-base-content">
                            <EyeOff className="size-5" />
                          </span>
                        )}
                      </button>
                    )}
                    <p className="text-xs text-base-content/70">{formatDate(line.createdAt)}</p>
                  </div>
                  <ActionMenu
                    label="Actions for this line"
                    actions={[
                      { label: 'Edit', icon: Pencil, onSelect: () => setEditing(line) },
                      { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void confirmRemove(line) },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {!showsAll && all.length > FIRST && (
          <Button size="sm" appearance="ghost" onClick={() => setShowsAll(true)}>{`Show all ${all.length}`}</Button>
        )}
      </div>
      {editing !== undefined && (
        <SavedLineModal media={media} line={editing ?? undefined} onClose={() => setEditing(undefined)} />
      )}
    </section>
  );
}
