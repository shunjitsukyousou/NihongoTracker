import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { toast } from 'react-toastify';
import { addOwnTitleFn, changeOwnTitleFn, setCoverFn } from '../api/trackerApi';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { typeOptions } from '../utils/logTypes';
import { textLang } from '../utils/mediaTitle';
import { readLength } from '../utils/ownTitles';
import { COVER_PIXELS, shrinkPhoto } from '../utils/photos';
import ImmersionLanguagePicker from './ImmersionLanguagePicker';
import Button from './ui/Button';
import DropdownSelect from './ui/DropdownSelect';
import Field from './ui/Field';
import Modal from './ui/Modal';

const TYPES = typeOptions(['vn', 'book']);
type OwnType = (typeof TYPES)[number]['value'];

interface OwnTitleModalProps {
  /** The title to change. Without it, the form adds a new one. */
  media?: IMediaDocument;
  initialName?: string;
  initialType?: string;
  onClose: () => void;
  onSaved?: (media: IMediaDocument) => void;
}

const lengthText = (length?: number) => (length ? String(length) : '');

/** Adds or changes a title that no source has. */
export default function OwnTitleModal({ media, initialName = '', initialType, onClose, onSaved }: OwnTitleModalProps) {
  const queryClient = useQueryClient();
  const languages = useImmersionLanguages();
  const [type, setType] = useState<OwnType | 'reading'>(media?.type === 'reading' ? 'reading' : (media?.type ?? initialType) === 'book' ? 'book' : 'vn');
  const [name, setName] = useState(media?.title.contentTitleNative ?? initialName.trim());
  const [characters, setCharacters] = useState(lengthText(media?.characters));
  const [pages, setPages] = useState(lengthText(media?.pageCount));
  const [author, setAuthor] = useState(media?.authors?.join(', ') ?? '');
  const [language, setLanguage] = useState(media?.originalLanguage || languages[0]);
  const [cover, setCover] = useState<{ picture: Blob; url: string } | null>(null);
  const [coverError, setCoverError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover.url); }, [cover]);

  const values = {
    name: name.trim(),
    characters: readLength(characters),
    pageCount: type === 'book' ? readLength(pages) : null,
    language,
    ...(type === 'reading' && { author }),
  };
  const lengthError = (length: number | null | undefined) =>
    submitted && length === undefined ? 'Enter a whole number above 0.' : undefined;

  const save = useMutation({
    mutationFn: async () => {
      const typed = { ...values, characters: values.characters ?? null, pageCount: values.pageCount ?? null };
      const saved = media ? await changeOwnTitleFn(media.contentId, typed) : await addOwnTitleFn(type, typed);
      if (!cover) return saved;
      try {
        const shown = await setCoverFn(type, saved.contentId, cover.picture, false);
        return { ...saved, contentImage: shown.contentImage };
      } catch (error) {
        // The title is saved, and its page can add the cover again.
        toast.error(`The title has no cover yet. ${getApiErrorMessage(error)}`);
        return saved;
      }
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries();
      onClose();
      onSaved?.(saved);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // React sends the event to the form around this dialog too.
    event.stopPropagation();
    setSubmitted(true);
    if (values.name && values.characters !== undefined && values.pageCount !== undefined) save.mutate();
  };
  const choose = async (file: File) => {
    setCoverError('');
    try {
      const picture = await shrinkPhoto(file, COVER_PIXELS);
      setCover({ picture, url: URL.createObjectURL(picture) });
    } catch (error) {
      setCoverError(getApiErrorMessage(error));
    }
  };

  return (
    <Modal open onClose={onClose} dismissable={!save.isPending} title={media ? 'Edit title' : 'Add a title by hand'}>
      <form onSubmit={submit} noValidate className="space-y-2">
        {!media && (
          <Field label="Type">
            <DropdownSelect
              className="select w-full"
              aria-label="Type"
              value={type}
              onChange={(event) => setType(event.target.value as OwnType)}
            >
              {TYPES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </DropdownSelect>
          </Field>
        )}
        <Field label="Name" required error={submitted && !values.name ? 'Enter a name.' : undefined}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={name}
              maxLength={300}
              lang={textLang(name, language)}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        {type === 'reading' && (
          <Field label="Author" aside="optional">
            {(id) => (
              <input
                id={id}
                className="input w-full focus:input-primary"
                value={author}
                maxLength={300}
                lang={textLang(author, language)}
                onChange={(event) => setAuthor(event.target.value)}
              />
            )}
          </Field>
        )}
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Field label="Characters" aside="optional" error={lengthError(values.characters)}>
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className="input w-full focus:input-primary"
                value={characters}
                onChange={(event) => setCharacters(event.target.value)}
              />
            )}
          </Field>
          {type === 'book' && (
            <Field label="Pages" aside="optional" error={lengthError(values.pageCount)}>
              {(id) => (
                <input
                  id={id}
                  inputMode="numeric"
                  className="input w-full focus:input-primary"
                  value={pages}
                  onChange={(event) => setPages(event.target.value)}
                />
              )}
            </Field>
          )}
        </div>
        <ImmersionLanguagePicker value={language} onChange={setLanguage} />
        {!media && (
          <Field label="Cover" aside="optional" error={coverError || undefined}>
            <div className="flex items-center gap-3">
              {cover && <img src={cover.url} alt="Chosen cover" className="h-20 rounded-box object-contain" />}
              <label className="btn btn-outline btn-sm">
                <ImagePlus className="h-4 w-4" />
                Choose a picture
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Picture for the cover"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void choose(file);
                  }}
                />
              </label>
            </div>
          </Field>
        )}
        <div className="modal-action">
          <Button appearance="ghost" disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending}>{media ? 'Save' : 'Add title'}</Button>
        </div>
      </form>
    </Modal>
  );
}
