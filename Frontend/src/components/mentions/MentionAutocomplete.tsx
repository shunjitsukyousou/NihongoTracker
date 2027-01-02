import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign, ChevronRight, Plus, Search } from 'lucide-react';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { toast } from 'react-toastify';
import { addNotePageFn, findNotesFn } from '../../api/notesApi';
import { multiSearchMediaFn } from '../../api/trackerApi';
import { noteColor } from '../../constants/noteColors';
import { useNotebook } from '../../hooks/useNotebook';
import { STEM_NOTEBOOK, type Notebook } from '../../utils/notebooks';
import { useDebounce } from '../../hooks/useDebounce';
import { useUserDataStore } from '../../store/userData';
import { hasAdultCover } from '../../utils/adultCover';
import { getApiErrorMessage } from '../../utils/apiError';
import { getTextareaCaretRect } from '../../utils/caretPosition';
import {
  buildMediaMention,
  isMentionableMediaType,
} from '../../utils/markdown';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { buildNoteMention, readScope, readTrigger, startTitle, type MentionTrigger } from '../../utils/noteMentions';
import { NotePlace } from '../notes/NoteMention';
import Spinner from '../ui/Spinner';
import MentionPickerModal from './MentionPickerModal';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';

const MIN_SEARCH_LENGTH = 2;
const RESULTS_PER_KIND = 5;
const POPOVER_WIDTH = 320;
const POPOVER_MAX_HEIGHT = 320;
const VIEWPORT_GUTTER = 8;

interface Option {
  id: string;
  kind: 'mention' | 'create' | 'browse';
  /** The heading above the first option of a group. */
  group?: string;
  token?: string;
  /** The category of a new page. */
  category?: string;
  /** The name of another title. Its pages show next. */
  title?: string;
  content: ReactNode;
}

interface MentionAutocompleteProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
  maxLength?: number;
  /** Suggests the pages of this notebook too, and makes new ones. */
  notebook?: Notebook;
  /** false where the text shows no mentions of works, such as in STEM. */
  hasWorks?: boolean;
}

function detectTrigger(textarea: HTMLTextAreaElement): MentionTrigger | null {
  if (document.activeElement !== textarea) return null;
  const { selectionStart, selectionEnd, value } = textarea;
  if (selectionStart !== selectionEnd) return null;
  return readTrigger(value.slice(0, selectionStart));
}

/**
 * Show suggestions while the author types `@name` or `[[name` in a textarea.
 * Keyboard: arrows move, Enter or Tab inserts, Escape closes until the next @.
 */
export default function MentionAutocomplete({
  textareaRef,
  onChange,
  maxLength,
  notebook: givenNotebook,
  hasWorks: showsWorks = true,
}: MentionAutocompleteProps) {
  // A title without story notes suggests only works.
  const ownNotebook = useNotebook(givenNotebook).data?.isOn ? givenNotebook : undefined;
  const queryClient = useQueryClient();
  const listboxId = useId();
  const [trigger, setTrigger] = useState<MentionTrigger | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [modalQuery, setModalQuery] = useState<string | null>(null);
  const dismissedStartRef = useRef<number | null>(null);
  const modalRangeRef = useRef<{ start: number; end: number } | null>(null);
  const blurAdult = useUserDataStore(
    (state) => state.user?.settings?.blurAdultContent ?? false
  );

  const query = trigger?.query ?? '';
  const debouncedQuery = useDebounce(query, 200);
  const scope = ownNotebook ? readScope(query) : { isStem: false, search: query };
  const notebook: Notebook | undefined = scope.isStem ? STEM_NOTEBOOK : ownNotebook;
  const categories = useNotebook(notebook).data?.categories;
  const hasWorks = showsWorks && !scope.isStem;
  const canSearch =
    hasWorks && trigger !== null && debouncedQuery.length >= MIN_SEARCH_LENGTH;

  const mediaQuery = useQuery({
    queryKey: ['mentionSearch', 'media', debouncedQuery, RESULTS_PER_KIND],
    queryFn: () =>
      multiSearchMediaFn({ search: debouncedQuery, perPage: RESULTS_PER_KIND }),
    enabled: canSearch,
    staleTime: 60 * 1000,
    meta: { silentError: true },
  });

  const search = (ownNotebook ? readScope(debouncedQuery).search : debouncedQuery).trim();
  const noteQuery = useQuery({
    queryKey: ['notes', 'find', notebook, search],
    queryFn: () => findNotesFn(notebook!, search),
    enabled: !!notebook && trigger !== null,
    staleTime: 10 * 1000,
    meta: { silentError: true },
  });

  const works = canSearch
    ? (mediaQuery.data ?? [])
        .filter((media) => isMentionableMediaType(media.type))
        .slice(0, RESULTS_PER_KIND)
    : [];
  const isSearchingNotes = !!notebook && (query !== debouncedQuery || noteQuery.isFetching);
  const isSearching =
    isSearchingNotes ||
    (hasWorks && query.length >= MIN_SEARCH_LENGTH &&
      (query !== debouncedQuery || mediaQuery.isFetching));

  const options = useMemo<Option[]>(() => {
    const mediaOptions: Option[] = works.flatMap((media) => {
      if (!isMentionableMediaType(media.type)) return [];
      const title = getMediaDisplayTitle(media);
      const isAdultImage = hasAdultCover(media);
      return [
        {
          id: `media-${media.type}-${media.contentId}`,
          kind: 'mention' as const,
          group: 'Works',
          token: buildMediaMention(media.type, media.contentId, title),
          content: (
            <>
              {media.contentImage ? (
                <img
                  src={media.contentImage}
                  alt=""
                  loading="lazy"
                  className={`h-9 w-6 shrink-0 rounded-sm object-cover ${
                    isAdultImage && blurAdult ? 'blur-sm' : ''
                  }`}
                />
              ) : (
                <span className="h-9 w-6 shrink-0 rounded-sm bg-base-300" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" lang={titleLang(media)}>{title}</span>
                <span className="block truncate text-xs text-base-content/70">
                  {MEDIA_TYPE_LABELS[media.type]}
                </span>
              </span>
            </>
          ),
        },
      ];
    });
    const browse: Option = {
      id: 'browse',
      kind: 'browse',
      content: (
        <>
          <Search className="h-4 w-4 shrink-0 opacity-60" />
          <span className="min-w-0 flex-1 truncate">
            {query.length >= MIN_SEARCH_LENGTH
              ? `Search all results for "${query}"`
              : 'Browse works'}
          </span>
        </>
      ),
    };
    const notes = notebook && noteQuery.data ? noteQuery.data.pages : [];
    const noteOptions = notes.map<Option>((note) => ({
      id: `${note.kind}-${note.id}`,
      kind: 'mention',
      group: 'Notes',
      token: buildNoteMention(note, note.name),
      content: (
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" lang={textLang(note.name, note.media?.originalLanguage)}>{note.name}</span>
          <NotePlace card={note} />
        </span>
      ),
    }));
    const name = scope.search.trim();
    const isSame = (other: string) => other.toLowerCase() === name.toLowerCase();
    const isKnown = notes.some((note) => isSame(note.name) || note.names.some(isSame));
    // The search comes first, so Enter never makes a page that exists already.
    // A slash names another title, and a new page goes only into this one.
    const canCreate = !!notebook && !!name && !/[/／]/.test(name) && !isSearchingNotes && noteQuery.isSuccess && !isKnown;
    const titleOptions = (notebook && noteQuery.data && !scope.isStem ? noteQuery.data.titles : []).map<Option>((media) => {
      const title = getMediaDisplayTitle(media);
      return {
        id: `title-${media.type}-${media.contentId}`,
        kind: 'mention',
        group: 'Pages of another story',
        title,
        content: (
          <>
            <span className="min-w-0 flex-1 truncate font-medium" lang={titleLang(media)}>{title}</span>
            <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
          </>
        ),
      };
    });
    const createOptions = (canCreate ? (categories ?? []) : []).map<Option>((category) => ({
      id: `create-${category.id}`,
      kind: 'create',
      group: `New ${scope.isStem ? 'STEM page' : 'page'} "${name}"`,
      category: category.id,
      content: (
        <>
          <Plus className="h-4 w-4 shrink-0 opacity-60" />
          <span className={`size-2 shrink-0 rounded-sm ${noteColor(category.color).dot}`} />
          <span className="min-w-0 flex-1 truncate">{category.name}</span>
        </>
      ),
    }));
    return [...noteOptions, ...titleOptions, ...mediaOptions, ...createOptions, ...(hasWorks ? [browse] : [])];
    // `works` is a new array each render. Its source data drives the memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaQuery.data, noteQuery.data, noteQuery.isSuccess, isSearchingNotes, notebook?.type, categories, scope.isStem, scope.search, canSearch, query, blurAdult, hasWorks]);

  const close = useCallback(() => setTrigger(null), []);

  const refresh = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const next = detectTrigger(textarea);
    if (!next || next.start === dismissedStartRef.current) {
      if (!next) dismissedStartRef.current = null;
      setTrigger(null);
      return;
    }
    setTrigger((previous) =>
      previous?.start === next.start && previous.query === next.query
        ? previous
        : next
    );
  }, [textareaRef]);

  const replaceRange = useCallback(
    (start: number, end: number, token: string, isOpen = false) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const { value } = textarea;
      const after = value.slice(end);
      // An open text waits for the name of a page, so nothing comes after it.
      const inserted = isOpen || after.startsWith(' ') ? token : `${token} `;
      const nextValue = value.slice(0, start) + inserted + after;
      if (maxLength !== undefined && nextValue.length > maxLength) return;
      const { selectionStart } = textarea;
      const shift = inserted.length - (end - start);
      // The owner can type on while the server makes a page. The cursor then stays after these letters.
      const cursor = selectionStart > end
        ? selectionStart + shift
        : start + inserted.length + (!isOpen && after.startsWith(' ') ? 1 : 0);
      const placeCursor = () => {
        textarea.focus();
        textarea.setSelectionRange(cursor, cursor);
        if (isOpen) refresh();
      };
      // The cursor must move before the next key. Otherwise a fast letter goes to the wrong place.
      flushSync(() => {
        onChange(nextValue);
        setTrigger(null);
      });
      if (document.activeElement === textarea) placeCursor();
      // An open dialog keeps the focus until it closes.
      else requestAnimationFrame(placeCursor);
    },
    [maxLength, onChange, refresh, textareaRef]
  );

  const choose = useCallback(
    (option: Option) => {
      const textarea = textareaRef.current;
      if (!textarea || !trigger) return;
      const end = textarea.selectionStart;
      if (option.kind === 'browse') {
        modalRangeRef.current = { start: trigger.start, end };
        setModalQuery(trigger.query);
        setTrigger(null);
        return;
      }
      if (option.token) replaceRange(trigger.start, end, option.token);
      if (option.title) replaceRange(trigger.start, end, startTitle(option.title), true);
      if (option.category && notebook) {
        const { start, query: typed } = trigger;
        setTrigger(null);
        addNotePageFn(notebook, { category: option.category, name: scope.search || typed }).then(
          (page) => {
            void queryClient.invalidateQueries({ queryKey: ['notes'] });
            replaceRange(start, end, buildNoteMention({ kind: 'note', id: page._id }, page.name));
            toast.success(`Page "${page.name}" added`);
          },
          (error) => toast.error(getApiErrorMessage(error))
        );
      }
    },
    [notebook, queryClient, replaceRange, scope.search, textareaRef, trigger]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [trigger?.start, debouncedQuery]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const handleBlur = () => setTrigger(null);
    const events = ['input', 'click', 'keyup', 'focus', 'select'] as const;
    events.forEach((name) => textarea.addEventListener(name, refresh));
    textarea.addEventListener('blur', handleBlur);
    return () => {
      events.forEach((name) => textarea.removeEventListener(name, refresh));
      textarea.removeEventListener('blur', handleBlur);
    };
  }, [refresh, textareaRef]);

  // Handle navigation keys on the element so that they never reach the editor's own shortcuts.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !trigger) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || (!options.length && event.key !== 'Escape')) return;
      let handled = true;
      if (event.key === 'ArrowDown') {
        setActiveIndex((index) => (index + 1) % options.length);
      } else if (event.key === 'ArrowUp') {
        setActiveIndex(
          (index) => (index - 1 + options.length) % options.length
        );
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        const option = options[activeIndex];
        if (option.kind === 'browse' && query.length < MIN_SEARCH_LENGTH) {
          handled = event.key === 'Tab';
          if (handled) choose(option);
        } else {
          choose(option);
        }
      } else if (event.key === 'Escape') {
        dismissedStartRef.current = trigger.start;
        close();
      } else {
        handled = false;
      }
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    textarea.addEventListener('keydown', handleKeyDown);
    return () => textarea.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, choose, close, options, query, textareaRef, trigger]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (trigger) {
      textarea.setAttribute('aria-autocomplete', 'list');
      textarea.setAttribute('aria-expanded', 'true');
      textarea.setAttribute('aria-controls', listboxId);
      textarea.setAttribute(
        'aria-activedescendant',
        `${listboxId}-${activeIndex}`
      );
    } else {
      textarea.setAttribute('aria-expanded', 'false');
      textarea.removeAttribute('aria-activedescendant');
    }
  }, [activeIndex, listboxId, textareaRef, trigger]);

  // A <dialog> renders in the top layer. Portal into it so that the menu shows above it.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !trigger) {
      setPosition(null);
      return;
    }
    setPortalTarget(textarea.closest('dialog') ?? document.body);

    const place = () => {
      const caret = getTextareaCaretRect(textarea, trigger.start);
      const left = Math.min(
        Math.max(caret.left, VIEWPORT_GUTTER),
        window.innerWidth - POPOVER_WIDTH - VIEWPORT_GUTTER
      );
      const below = caret.top + caret.height + 4;
      const fitsBelow =
        below + POPOVER_MAX_HEIGHT <= window.innerHeight ||
        caret.top < POPOVER_MAX_HEIGHT;
      setPosition(
        fitsBelow
          ? { left: Math.max(left, VIEWPORT_GUTTER), top: below }
          : {
              left: Math.max(left, VIEWPORT_GUTTER),
              bottom: window.innerHeight - caret.top + 4,
            }
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [textareaRef, trigger]);

  useEffect(() => {
    document
      .getElementById(`${listboxId}-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, listboxId]);

  const first = options[0]?.kind;
  const showNoResults =
    (canSearch || (!!notebook && !!scope.search.trim())) && !isSearching && first !== 'mention';

  const renderOption = (option: Option, index: number) => (
    <li
      id={`${listboxId}-${index}`}
      role="option"
      aria-selected={index === activeIndex}
      className={`flex cursor-pointer items-center gap-2.5 rounded-field px-2.5 py-1.5 text-sm ${
        index === activeIndex ? 'bg-base-200' : ''
      }`}
      onMouseEnter={() => setActiveIndex(index)}
      onClick={() => choose(option)}
    >
      {option.content}
    </li>
  );

  const popover =
    trigger && position && portalTarget
      ? createPortal(
          <div
            className="surface-raised fixed z-50 flex flex-col overflow-hidden"
            style={{
              ...position,
              width: POPOVER_WIDTH,
              maxWidth: `calc(100vw - ${VIEWPORT_GUTTER * 2}px)`,
              maxHeight: POPOVER_MAX_HEIGHT,
            }}
            // Keep focus in the textarea while the author clicks an option.
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="flex items-center gap-2 border-b border-base-300 px-3 py-2 text-xs text-base-content/70">
              <AtSign className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                {scope.search.length >= (notebook ? 1 : MIN_SEARCH_LENGTH)
                  ? `Mentions ${scope.isStem ? 'in STEM ' : ''}for "${scope.search}"`
                  : notebook
                    ? scope.isStem
                      ? 'Mention a topic or a page of STEM: type its name'
                      : 'Mention a page: type its name'
                    : 'Mention a work: keep typing a title'}
              </span>
              {isSearching && <Spinner size="xs" />}
            </div>
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Mention"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1"
            >
              {showNoResults && (
                <li
                  role="presentation"
                  className="px-2.5 py-2 text-xs text-base-content/70"
                >
                  {`No results for "${scope.search}".`}
                </li>
              )}
              {options.map((option, index) => (
                <Fragment key={option.id}>
                  {option.group && option.group !== options[index - 1]?.group && (
                    <li
                      role="presentation"
                      className="truncate px-2.5 pb-1 pt-1.5 text-xs font-semibold text-base-content/70"
                    >
                      {option.group}
                    </li>
                  )}
                  {option.kind === 'browse' && index > 0 && (
                    <li role="presentation" className="my-1 border-t border-base-300" />
                  )}
                  {renderOption(option, index)}
                </Fragment>
              ))}
            </ul>
            <p className="hidden border-t border-base-300 px-3 py-1.5 text-[0.7rem] text-base-content/70 sm:block">
              ↑↓ to move, Enter to insert, Esc to close
              {ownNotebook && ownNotebook.type !== 'stem' && !scope.isStem && '. STEM/ finds STEM notes'}
            </p>
          </div>,
          portalTarget
        )
      : null;

  return (
    <>
      {popover}
      {createPortal(
        <MentionPickerModal
          open={modalQuery !== null}
          initialQuery={modalQuery ?? ''}
          onClose={() => setModalQuery(null)}
          onSelect={(token) => {
            const range = modalRangeRef.current;
            if (range) replaceRange(range.start, range.end, token);
          }}
        />,
        document.body
      )}
    </>
  );
}
