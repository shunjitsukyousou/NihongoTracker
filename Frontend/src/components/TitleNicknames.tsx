import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Tag, X } from 'lucide-react';
import { setNicknamesFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import Button from './ui/Button';
import Field from './ui/Field';
import Modal from './ui/Modal';

/** The queries that find titles by their names. */
const SEARCHES = ['titleMatches', 'searchMedia', 'mentionSearch', 'title-search', 'logs'];

/** The names that the owner gives a title for the search. Each change is saved at once. */
export default function TitleNicknames({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const { contentId, type, nicknames = [] } = media;

  const save = useMutation({
    mutationFn: (names: string[]) => setNicknamesFn(type, contentId, names),
    onSuccess: (saved, sent) => {
      queryClient.setQueriesData<IMediaDocument>({ queryKey: ['media', contentId, type] }, (before) =>
        before && { ...before, nicknames: saved });
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.some((part) => SEARCHES.includes(String(part))) });
      if (saved.length < sent.length) setError('This title has this nickname already.');
      else if (sent.length > nicknames.length) setText('');
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
  });
  const change = (names: string[]) => {
    setError('');
    save.mutate(names);
  };
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (text.trim()) change([...nicknames, text]);
    else setError('Enter a nickname.');
  };

  return (
    <>
      <Button
        appearance="outline"
        block
        onClick={() => {
          setText('');
          setError('');
          setOpen(true);
        }}
      >
        <Tag className="w-4 h-4" />
        Nicknames
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Nicknames" size="sm">
        {nicknames.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2" aria-label="Nicknames">
            {nicknames.map((name) => (
              <li key={name} className="badge badge-soft h-auto max-w-full gap-1 py-1 pr-1">
                <span className="min-w-0 break-words">{name}</span>
                <Button
                  appearance="ghost"
                  size="xs"
                  shape="circle"
                  aria-label={`Remove ${name}`}
                  disabled={save.isPending}
                  onClick={() => change(nicknames.filter((other) => other !== name))}
                >
                  <X className="h-3 w-3" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} noValidate>
          <Field label="New nickname" hint="Only the search uses it." error={error}>
            {(id) => (
              <div className="flex gap-2">
                <input
                  id={id}
                  className="input min-w-0 flex-1 focus:input-primary"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                />
                <Button type="submit" variant="primary" loading={save.isPending}>Add</Button>
              </div>
            )}
          </Field>
        </form>
      </Modal>
    </>
  );
}
