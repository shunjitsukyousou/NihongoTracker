import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image as ImageIcon, ImagePlus, Undo2 } from 'lucide-react';
import { markCoverFn, resetCoverFn, setCoverFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { COVER_PIXELS, shrinkPhoto } from '../utils/photos';
import Button from './ui/Button';
import Modal from './ui/Modal';

/** Replaces the cover of a title with a picture of the owner. Each change is saved at once. */
export default function TitleCover({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  /** The new mark until the server answers. */
  const [mark, setMark] = useState<boolean | null>(null);
  const { contentId, type, sourceCover } = media;
  const isOwn = Boolean(sourceCover);
  const isAdult = Boolean(type === 'vn' ? media.isAdultImage : media.isAdult);

  const change = useMutation({
    mutationFn: (save: () => ReturnType<typeof resetCoverFn>) => save(),
    onMutate: () => setError(''),
    onSuccess: (cover) => {
      queryClient.setQueriesData<IMediaDocument>({ queryKey: ['media', contentId, type] }, (before) =>
        before && { ...before, ...cover, contentImage: cover.contentImage ?? undefined });
      // Almost every page shows covers.
      void queryClient.invalidateQueries();
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
    onSettled: () => setMark(null),
  });
  const choose = (file: File) =>
    change.mutate(async () => setCoverFn(type, contentId, await shrinkPhoto(file, COVER_PIXELS), isAdult));

  return (
    <>
      <Button
        appearance="outline"
        block
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        <ImageIcon className="h-4 w-4" />
        Change cover
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Cover" size="sm">
        {open && (
          <div className="flex flex-col items-center gap-4">
            {media.contentImage && (
              <img src={media.contentImage} alt="Current cover" className="max-h-72 max-w-full rounded-box object-contain" />
            )}
            {isOwn && (
              <label className="label cursor-pointer gap-3">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  checked={mark ?? isAdult}
                  disabled={change.isPending}
                  onChange={(event) => {
                    const marked = event.target.checked;
                    setMark(marked);
                    change.mutate(() => markCoverFn(type, contentId, marked));
                  }}
                />
                This picture is adult content
              </label>
            )}
            {error && <p role="alert" className="text-sm text-error">{error}</p>}
            <div className="flex w-full flex-col gap-2">
              <Button variant="primary" block loading={change.isPending} onClick={() => input.current?.click()}>
                {!change.isPending && <ImagePlus className="h-4 w-4" />}
                Choose a picture
              </Button>
              {isOwn && (
                <Button
                  appearance="outline"
                  block
                  disabled={change.isPending}
                  onClick={() => change.mutate(() => resetCoverFn(type, contentId))}
                >
                  <Undo2 className="h-4 w-4" />
                  Use the original cover
                </Button>
              )}
            </div>
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Picture for the cover"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // The same file again must also count as a change.
                event.target.value = '';
                if (file) choose(file);
              }}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
