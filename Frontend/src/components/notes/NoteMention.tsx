import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useInRouterContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getNoteColorsFn, getNotePreviewFn, type INoteCard } from '../../api/notesApi';
import { noteColor } from '../../constants/noteColors';
import { theoryState } from '../../constants/theoryStates';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { noteTargetPath, type NoteMentionPart } from '../../utils/noteMentions';
import { plural } from '../../utils/plural';
import { buttonClass } from '../ui/buttons';
import Spinner from '../ui/Spinner';
import { MentionsStay } from './mentionsStay';
import NotePicture from './NotePicture';

const OPEN_MS = 150;
/** The pointer has this time to reach the preview. */
const CLOSE_MS = 200;
const WIDTH = 320;
const EDGE = 8;

/** The category of a page with the state of a theory and its title or its subject, such as "Characters · 潮待ちの灯台". */
export function NotePlace({ card }: { card: Pick<INoteCard, 'category' | 'state' | 'media' | 'path' | 'type'> }) {
  const state = theoryState(card.state);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-base-content/70">
      <span className={`size-2 shrink-0 rounded-sm ${noteColor(card.category?.color).dot}`} aria-hidden="true" />
      <span className="truncate">
        {card.category?.name ?? 'No category'}
        {state && (
          <>
            {' · '}
            <state.icon className={`mr-1 inline size-3.5 align-text-bottom ${state.color}`} aria-hidden="true" />
            {state.label}
          </>
        )}
        {card.media && (
          <>
            {' · '}
            <span lang={titleLang(card.media)}>{getMediaDisplayTitle(card.media)}</span>
          </>
        )}
        {card.path?.length ? ` · ${card.path.join(' › ')}` : card.type === 'stem' && card.category?.id !== 'topic' ? ' · STEM' : ''}
      </span>
    </span>
  );
}

/** A mention of a page or a topic. It shows a preview under the pointer, or after a tap. */
export default function NoteMention({ kind, id, label }: NoteMentionPart) {
  const stays = useContext(MentionsStay);
  const hasRouter = useInRouterContext();
  const anchor = useRef<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pointer = useRef('mouse');
  const [isOpen, setIsOpen] = useState(false);
  const [isTapped, setIsTapped] = useState(false);
  const colors = useQuery({
    queryKey: ['notes', 'colors'],
    queryFn: getNoteColorsFn,
    enabled: kind === 'note',
    staleTime: 60_000,
    meta: { silentError: true },
  });
  const isGone = kind === 'note' && !!colors.data && !colors.data[id];

  const later = (open: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIsOpen(open), open ? OPEN_MS : CLOSE_MS);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setIsOpen(false);
    setIsTapped(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (isGone) return <span lang={textLang(label)}>{label}</span>;

  const onClick = (event: MouseEvent) => {
    // The card behind the text has an action of its own.
    event.stopPropagation();
    if (!stays && pointer.current === 'mouse') return close();
    event.preventDefault();
    window.clearTimeout(timer.current);
    setIsTapped(!stays);
    setIsOpen(true);
  };
  const { mention } = noteColor(kind === 'topic' ? 'info' : colors.data?.[id]);
  const shared = {
    lang: textLang(label),
    className: `not-prose mention-chip cursor-pointer rounded px-1 py-px font-medium text-base-content underline decoration-dotted decoration-2 underline-offset-4 ${mention}`,
    onClick,
    onPointerDown: (event: { pointerType: string }) => {
      pointer.current = event.pointerType;
    },
    onPointerEnter: (event: { pointerType: string }) => event.pointerType === 'mouse' && later(true),
    onPointerLeave: (event: { pointerType: string }) => event.pointerType === 'mouse' && later(false),
    onFocus: () => {
      if (anchor.current?.matches(':focus-visible')) later(true);
    },
    onBlur: () => later(false),
    onKeyDown: () => {
      pointer.current = 'mouse';
    },
  };
  const target = { kind, id };
  return (
    <>
      {stays || !hasRouter ? (
        <button type="button" ref={(node) => void (anchor.current = node)} {...shared}>
          {label}
        </button>
      ) : (
        <Link to={noteTargetPath(target)} ref={(node) => void (anchor.current = node)} {...shared}>
          {label}
        </Link>
      )}
      {isOpen && anchor.current && (
        <Preview
          target={target}
          anchor={anchor.current}
          showsLink={isTapped}
          onClose={close}
          onEnter={() => window.clearTimeout(timer.current)}
          onLeave={() => !isTapped && later(false)}
        />
      )}
    </>
  );
}

function Preview({ target, anchor, showsLink, onClose, onEnter, onLeave }: {
  target: { kind: NoteMentionPart['kind']; id: string };
  anchor: HTMLElement;
  showsLink: boolean;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const { data, isError } = useQuery({
    queryKey: ['notes', 'preview', target.kind, target.id],
    queryFn: () => getNotePreviewFn(target),
    staleTime: 10_000,
    retry: false,
    meta: { silentError: true },
  });

  useLayoutEffect(() => {
    const place = anchor.getClientRects()[0];
    const height = box.current?.offsetHeight ?? 0;
    if (!place) return;
    const below = place.bottom + EDGE;
    const fits = below + height <= window.innerHeight - EDGE;
    setStyle({
      left: Math.max(EDGE, Math.min(place.left, window.innerWidth - WIDTH - EDGE)),
      top: fits ? below : Math.max(EDGE, place.top - height - EDGE),
    });
  }, [anchor, data, isError, showsLink]);

  const closeNow = useRef(onClose);
  useEffect(() => {
    closeNow.current = onClose;
  });
  useEffect(() => {
    const close = () => closeNow.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The first Escape closes only the preview, and not the dialog below it.
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPress = (event: PointerEvent) => {
      const pressed = event.target as Node;
      if (!box.current?.contains(pressed) && !anchor.contains(pressed)) close();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPress);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPress);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className="surface-raised fixed z-50 space-y-2 p-3 text-left text-sm font-normal text-base-content"
      style={{ ...style, width: WIDTH, maxWidth: `calc(100vw - ${EDGE * 2}px)` }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onClick={(event) => event.stopPropagation()}
    >
      {data ? (
        <>
          <div className="flex gap-3">
            {data.image && <NotePicture page={data} className="h-16 w-12" />}
            <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-base font-semibold wrap-anywhere" lang={textLang(data.name, data.media?.originalLanguage)}>{data.name}</p>
            {data.names.length > 0 && <p className="line-clamp-1 text-xs text-base-content/70">{data.names.join(', ')}</p>}
            <NotePlace card={data} />
            </div>
          </div>
          <p className="line-clamp-6 wrap-anywhere whitespace-pre-line">{data.text || 'Nothing written yet.'}</p>
          <p className="text-xs text-base-content/70">{`Mentioned in ${data.mentions} ${plural(data.mentions, 'place', 'places')}`}</p>
          {showsLink && (
            <Link to={noteTargetPath(target)} className={buttonClass({ size: 'sm' })} onClick={onClose}>
              Open page
            </Link>
          )}
        </>
      ) : isError ? (
        <p>The preview did not load.</p>
      ) : (
        <Spinner size="sm" />
      )}
    </div>,
    // A dialog is in the top layer, so its preview must be in it too.
    anchor.closest('dialog') ?? document.body,
  );
}
