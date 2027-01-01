import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardPen } from 'lucide-react';
import { toast } from 'react-toastify';
import { saveNoteDraftFn, type INotebook } from '../../api/notesApi';
import { useOpenLog } from '../../hooks/useLogStart';
import { notebookKey } from '../../hooks/useNotebook';
import type { IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { titleStart } from '../../utils/logStart';
import type { Notebook } from '../../utils/notebooks';
import Button from '../ui/Button';
import NoteTextarea from './NoteTextarea';

const SAVE_AFTER = 800;

/** The note that the owner writes during a session. It saves itself, and the next log of the title starts with it. */
export default function ReadingNote({ media, notebook, first }: { media: IMediaDocument; notebook: Notebook; first: string }) {
  const queryClient = useQueryClient();
  const openLog = useOpenLog();
  const [text, setText] = useState(first);
  const [state, setState] = useState<'saved' | 'waiting' | 'failed'>('saved');
  const current = useRef({ text: first, saved: first });
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef(Promise.resolve());

  const save = useCallback(() => {
    window.clearTimeout(timer.current);
    // One save after another, so an older text never replaces a newer one.
    saving.current = saving.current.then(async () => {
      const { text: now, saved } = current.current;
      if (now === saved) return;
      try {
        await saveNoteDraftFn(notebook, now);
        current.current.saved = now;
        queryClient.setQueryData<INotebook>(notebookKey(notebook), (old) => old && { ...old, draft: now.trim() ? now : '' });
        if (current.current.text === now) setState('saved');
      } catch (error) {
        setState('failed');
        toast.error(getApiErrorMessage(error, 'The note is not saved'));
      }
    });
    return saving.current;
  }, [notebook, queryClient]);
  useEffect(() => () => void save(), [save]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (current.current.text !== current.current.saved) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const change = (next: string) => {
    setText(next);
    setState('waiting');
    current.current.text = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_AFTER);
  };
  const log = async () => {
    await save();
    if (current.current.text === current.current.saved) openLog(titleStart(media));
  };
  return (
    <section className="surface space-y-2 p-4 sm:p-6" aria-labelledby="reading-note">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="reading-note" className="text-xl font-semibold">Note for the next log</h2>
        <Button size="sm" onClick={() => void log()}>
          <ClipboardPen className="h-4 w-4" />
          Log this session
        </Button>
      </div>
      <label htmlFor="reading-note-text" className="sr-only">Note for the next log</label>
      <NoteTextarea id="reading-note-text" rows={4} value={text} onChange={change} notebook={notebook} />
      <p className="text-xs text-base-content/70" aria-live="polite">
        {state === 'failed' ? 'Not saved' : text.trim() ? (state === 'saved' ? 'Saved' : 'Saving...') : 'Type @ or [[ to mention a page, or to make a new one.'}
      </p>
    </section>
  );
}
