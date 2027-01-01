import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { toast } from 'react-toastify';
import { addGamePictureFn, gamePictureUrl } from '../../api/gamePicturesApi';
import { addSavedLineFn, getTexthookerLinesFn, updateSavedLineFn, type ISavedLine } from '../../api/savedLinesApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { gamePicturesKey, isAdultWork, useGamePictures, type PictureTitle } from '../../hooks/useGamePictures';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { textLang } from '../../utils/mediaTitle';
import { shrinkPhoto } from '../../utils/photos';
import NoteTextarea from '../notes/NoteTextarea';
import Button from '../ui/Button';
import Field from '../ui/Field';
import Modal from '../ui/Modal';

interface SavedLineModalProps {
  media: PictureTitle & { originalLanguage?: string | null };
  /** The line to edit. Without it, the modal adds one. */
  line?: ISavedLine;
  /** The first picture of a new line. */
  picture?: string;
  onClose: () => void;
}

/** Adds or edits a line. It is mounted only while it is open. */
export default function SavedLineModal({ media, line, picture: firstPicture = '', onClose }: SavedLineModalProps) {
  const queryClient = useQueryClient();
  const notebook = useMemo(() => ({ type: media.type, mediaId: media.contentId }), [media.type, media.contentId]);
  const { formatDateTime } = useDateFormatting();
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);
  const saved = { text: line?.text ?? '', note: line?.note ?? '', picture: line?.picture ?? (line ? '' : firstPicture) };
  const [form, setForm] = useState(saved);
  const [error, setError] = useState<string>();
  const [showsHeard, setShowsHeard] = useState(false);
  const [filter, setFilter] = useState('');
  const pictures = useGamePictures(media);
  const heard = useQuery({
    queryKey: ['savedLines', 'texthooker', media.type, media.contentId],
    queryFn: () => getTexthookerLinesFn(media.type, media.contentId),
    enabled: !line,
    staleTime: 0,
  });
  const change = (values: Partial<typeof form>) => {
    setError(undefined);
    setForm((current) => ({ ...current, ...values }));
  };
  const isEdited = form.text !== saved.text || form.note !== saved.note || form.picture !== saved.picture;

  const save = useMutation({
    // A line whose picture is on another computer keeps it, because only a change goes out.
    mutationFn: () => (line
      ? updateSavedLineFn(line._id, {
          text: form.text,
          note: form.note,
          picture: form.picture === saved.picture ? undefined : form.picture,
        })
      : addSavedLineFn(media.type, media.contentId, form)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['savedLines', media.type, media.contentId] });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      toast.success('Line saved');
      onClose();
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
  });
  const upload = useMutation({
    mutationFn: async (file: File) => addGamePictureFn(media.type, media.contentId, await shrinkPhoto(file)),
    onSuccess: async ({ name }) => {
      await queryClient.invalidateQueries({ queryKey: gamePicturesKey(media) });
      change({ picture: name });
    },
    onError: (failure) => toast.error(getApiErrorMessage(failure)),
  });
  const submit = () => {
    if (form.text.trim()) save.mutate();
    else setError('Write the line');
  };
  const lines = (heard.data ?? []).filter(({ text }) => text.includes(filter.trim())).slice(0, 50);
  const isBlurred = blurAdult && isAdultWork(media);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      dismissable={!isEdited}
      title={line ? 'Edit line' : 'Save a line'}
      actions={
        <>
          <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>Save</Button>
        </>
      }
    >
      <div className="space-y-2">
        <Field label="Line" required error={error}>
          {(id) => (
            <textarea
              id={id}
              rows={3}
              maxLength={2000}
              className="textarea w-full focus:textarea-primary"
              lang={textLang(form.text, line?.language ?? media.originalLanguage)}
              value={form.text}
              onChange={(event) => change({ text: event.target.value })}
            />
          )}
        </Field>
        {heard.data && heard.data.length > 0 && (
          <div className="space-y-2">
            <Button size="sm" aria-expanded={showsHeard} onClick={() => setShowsHeard(!showsHeard)}>
              From the texthooker
            </Button>
            {showsHeard && (
              <>
                <input
                  type="search"
                  className="input input-sm w-full focus:input-primary"
                  aria-label="Search the lines of the texthooker"
                  placeholder="Search"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
                <ul className="surface-muted max-h-48 overflow-y-auto p-1">
                  {lines.map(({ id, text }) => (
                    <li key={id}>
                      <button
                        type="button"
                        className="w-full rounded-field px-2 py-1 text-left text-sm hover:bg-base-300"
                        lang={textLang(text, media.originalLanguage)}
                        onClick={() => {
                          change({ text });
                          setShowsHeard(false);
                        }}
                      >
                        {text}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        <Field label="Note">
          {(id) => (
            <NoteTextarea id={id} rows={2} maxLength={2000} value={form.note} onChange={(note) => change({ note })} notebook={notebook} />
          )}
        </Field>
        <Field label="Picture">
          <div className="flex gap-2 overflow-x-auto p-1" role="group" aria-label="Picture">
            {/* The input covers the label, so the keyboard can reach it. */}
            <label className="btn btn-outline relative h-20 w-28 shrink-0 flex-col text-xs" aria-disabled={upload.isPending}>
              <ImagePlus className="size-5" />
              {upload.isPending ? 'Adding...' : 'Add a file'}
              <input
                type="file"
                accept="image/*"
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Add a file"
                disabled={upload.isPending}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) upload.mutate(file);
                }}
              />
            </label>
            {pictures.map(({ name, at }) => {
              const isChosen = form.picture === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={isChosen}
                  aria-label={`Picture of ${formatDateTime(at)}`}
                  className={
                    isChosen
                      ? 'h-20 w-28 shrink-0 overflow-hidden rounded-box ring-2 ring-primary'
                      : 'h-20 w-28 shrink-0 overflow-hidden rounded-box opacity-70 hover:opacity-100'
                  }
                  onClick={() => change({ picture: isChosen ? '' : name })}
                >
                  <img
                    src={gamePictureUrl(media.type, media.contentId, name)}
                    alt=""
                    loading="lazy"
                    className={isBlurred ? 'size-full object-cover blur-sm' : 'size-full object-cover'}
                  />
                </button>
              );
            })}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
