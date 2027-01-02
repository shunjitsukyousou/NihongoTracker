import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, ChevronLeft, ChevronRight, EyeOff, Quote, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteGamePictureFn, gamePictureUrl } from '../../api/gamePicturesApi';
import { useArrowSteps } from '../../hooks/useArrowSteps';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { gamePicturesKey, isAdultWork, useGamePictures } from '../../hooks/useGamePictures';
import type { IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import SavedLineModal from '../savedLines/SavedLineModal';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

/** The most pictures before the owner asks for all. */
const FIRST = 9;

/** The pictures that the owner took in the game. They are only on this computer. */
export default function GamePictures({ media, blurAdult }: {
  media: IMediaDocument;
  blurAdult: boolean;
}) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const [open, setOpen] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const [lineWith, setLineWith] = useState<string | null>(null);
  const pictures = useGamePictures(media);
  const remove = useMutation({
    mutationFn: (name: string) => deleteGamePictureFn(media.type, media.contentId, name),
    onSuccess: () => {
      setOpen(null);
      void queryClient.invalidateQueries({ queryKey: gamePicturesKey(media) });
      void queryClient.invalidateQueries({ queryKey: ['savedLines', media.type, media.contentId] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const index = pictures.findIndex(({ name }) => name === open);
  const current = pictures[index];
  const step = (delta: number) => setOpen(pictures[(index + delta + pictures.length) % pictures.length].name);
  const viewer = useRef<HTMLDivElement>(null);
  useArrowSteps(step, Boolean(current) && pictures.length > 1, viewer);
  if (pictures.length === 0) return null;

  const isBlurred = blurAdult && isAdultWork(media);
  const urlOf = (name: string) => gamePictureUrl(media.type, media.contentId, name);
  const confirmRemove = async (name: string) => {
    if (await confirmDialog('Delete this picture? It cannot come back.', { destructive: true, confirmLabel: 'Delete' })) {
      remove.mutate(name);
    }
  };

  return (
    <section className="card surface" aria-labelledby="game-pictures">
      <div className="card-body">
        <h2 id="game-pictures" className="card-title mb-2 text-xl">
          <Camera className="size-5" />
          My pictures
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {pictures.slice(0, showsAll ? undefined : FIRST).map(({ name, at }) => (
            <button
              key={name}
              type="button"
              className="relative aspect-video overflow-hidden rounded-box bg-base-300"
              aria-label={`Open the picture of ${formatDateTime(at)}`}
              onClick={() => setOpen(name)}
            >
              <img
                src={urlOf(name)}
                alt=""
                loading="lazy"
                className={isBlurred ? 'size-full scale-110 object-cover blur-md' : 'size-full object-cover'}
              />
              {isBlurred && (
                <span className="absolute inset-0 flex items-center justify-center text-base-content">
                  <EyeOff className="size-5" />
                </span>
              )}
            </button>
          ))}
        </div>
        {!showsAll && pictures.length > FIRST && (
          <Button size="sm" appearance="ghost" onClick={() => setShowsAll(true)}>
            {`Show all ${pictures.length}`}
          </Button>
        )}
      </div>

      <Modal open={Boolean(current)} onClose={() => setOpen(null)} size="xl" title={current && formatDateTime(current.at)}>
        {current && (
          <div ref={viewer} className="flex flex-col gap-3">
            <img src={urlOf(current.name)} alt="" className="h-auto w-full rounded-box" />
            <div className="flex items-center justify-between">
              <Button appearance="ghost" size="sm" aria-label="Previous picture" disabled={pictures.length < 2} onClick={() => step(-1)}>
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setLineWith(current.name);
                  setOpen(null);
                }}
              >
                <Quote className="size-4" />
                Save a line with it
              </Button>
              <Button variant="error" appearance="ghost" size="sm" loading={remove.isPending} onClick={() => void confirmRemove(current.name)}>
                <Trash2 className="size-4" />
                Delete
              </Button>
              <Button appearance="ghost" size="sm" aria-label="Next picture" disabled={pictures.length < 2} onClick={() => step(1)}>
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </Modal>
      {lineWith && <SavedLineModal media={media} picture={lineWith} onClose={() => setLineWith(null)} />}
    </section>
  );
}
