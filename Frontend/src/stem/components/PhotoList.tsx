import { useState } from 'react';
import { ImageOff, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { PHOTO_LABELS } from '../photos';
import type { StemPhoto } from '../types';

interface PhotoListProps {
  photos: StemPhoto[];
  /** Small pictures for a form. Otherwise the text in a photo is large enough to read. */
  small?: boolean;
  onDelete?: (photo: StemPhoto) => void;
}

/** Photos of one exercise. A press on one shows it in a window. */
export default function PhotoList({ photos, small = false, onDelete }: PhotoListProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  if (!photos.length) return null;
  const open = photos.find((photo) => photo._id === openId);
  const nameOf = (photo: StemPhoto) =>
    photos.length > 1 ? `${PHOTO_LABELS[photo.kind]}, ${photos.indexOf(photo) + 1} of ${photos.length}` : PHOTO_LABELS[photo.kind];

  const picture = (photo: StemPhoto, className: string) =>
    failed.includes(photo._id) ? (
      // The sync brings the record of another computer only after its file, so this file got lost here.
      <span className="flex items-center gap-2 p-3 text-sm text-base-content/70">
        <ImageOff className="h-5 w-5 shrink-0" aria-hidden="true" />
        {small ? 'Missing' : 'This photo is missing on this computer.'}
      </span>
    ) : (
      <img
        src={photo.url}
        alt={nameOf(photo)}
        className={className}
        onError={() => setFailed((ids) => [...ids, photo._id])}
      />
    );

  return (
    <>
      <ul className={small ? 'flex flex-wrap gap-2' : 'space-y-2'}>
        {photos.map((photo) => (
          <li key={photo._id}>
            <button
              type="button"
              aria-label={`Open: ${nameOf(photo)}`}
              className={
                small
                  ? 'block cursor-zoom-in overflow-hidden rounded-field border border-base-300'
                  : 'flex w-full cursor-zoom-in justify-center overflow-hidden rounded-box border border-base-300 bg-base-200'
              }
              onClick={() => {
                setZoomed(false);
                setOpenId(photo._id);
              }}
            >
              {picture(photo, small ? 'h-20 w-20 object-cover' : 'max-h-112 max-w-full object-contain')}
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal
          open
          size="xl"
          title={nameOf(open)}
          onClose={() => setOpenId(null)}
          actions={
            onDelete && (
              <Button
                variant="error"
                appearance="ghost"
                onClick={() => {
                  setOpenId(null);
                  onDelete(open);
                }}
              >
                <Trash2 className="h-4 w-4" />
                Delete photo
              </Button>
            )
          }
        >
          <div className="max-h-[70dvh] overflow-auto rounded-box">
            <button
              type="button"
              aria-label={zoomed ? 'Show the whole photo' : 'Show the photo larger'}
              className={zoomed ? 'block cursor-zoom-out' : 'mx-auto block cursor-zoom-in'}
              onClick={() => setZoomed((value) => !value)}
            >
              {picture(open, zoomed ? 'max-w-none' : 'max-h-[70dvh] max-w-full object-contain')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
