import { useEffect, useState } from 'react';
import { Dices } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IMediaDocument } from '../types';
import { useUserDataStore } from '../store/userData';
import {
  mediaSelectionKey,
  pickRandomMedia,
  type RandomPickScope,
} from '../utils/immersionList';
import Modal from './ui/Modal';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';

const SCOPE_LABELS = {
  backlog: 'Whole backlog',
  planning: 'Planning',
};

const EMPTY_LABELS = {
  backlog: 'No unfinished title that is not dropped matches the type filter.',
  planning: 'No title with the Planning status matches the type filter.',
};

const SCOPES: RandomPickScope[] = ['planning', 'backlog'];

/** Picks a random title of the list from Planning or from the whole backlog. */
function RandomPickModal({
  open,
  onClose,
  media,
}: {
  open: boolean;
  onClose: () => void;
  /** The titles of the list that match the type filter. */
  media: IMediaDocument[];
}) {
  const { user } = useUserDataStore();
  const blurAdult = user?.settings?.blurAdultContent ?? true;
  const [scope, setScope] = useState<RandomPickScope>('planning');
  const [pick, setPick] = useState<IMediaDocument | null>(null);

  const draw = (nextScope: RandomPickScope, previous: IMediaDocument | null) =>
    setPick(pickRandomMedia(media, nextScope, previous ? mediaSelectionKey(previous) : null));

  useEffect(() => {
    if (open) draw(scope, null);
    // A new pick only when the dialog opens. Scope changes draw in their handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const title = pick ? getMediaDisplayTitle(pick) : '';
  const image = pick ? pick.contentImage || pick.coverImage : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="What should I start next?"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={() => draw(scope, pick)}>
            <Dices className="w-4 h-4" />
            Pick another
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="join w-full" role="group" aria-label="Pick from">
          {SCOPES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              className={scope === value ? 'join-item btn btn-primary btn-sm flex-1' : 'join-item btn btn-outline btn-sm flex-1'}
              onClick={() => {
                setScope(value);
                draw(value, null);
              }}
            >
              {SCOPE_LABELS[value]}
            </button>
          ))}
        </div>
        {pick ? (
          <Link
            to={`/${encodeURIComponent(pick.type)}/${encodeURIComponent(pick.contentId)}`}
            className="flex items-center gap-4 rounded-box surface-muted p-3 hover:bg-base-200"
            onClick={onClose}
          >
            {image ? (
              <img
                src={image}
                alt=""
                className={`h-28 w-20 shrink-0 rounded-field object-cover ${blurAdult && (pick.isAdult || pick.isAdultImage) ? 'blur-sm' : ''}`}
              />
            ) : null}
            <span className="min-w-0">
              <span className="block text-lg font-semibold line-clamp-3" lang={titleLang(pick)}>{title}</span>
              <span className="block text-sm text-base-content/70">Open the title page</span>
            </span>
          </Link>
        ) : (
          <p className="text-sm text-base-content/70">{EMPTY_LABELS[scope]}</p>
        )}
      </div>
    </Modal>
  );
}

export default RandomPickModal;
