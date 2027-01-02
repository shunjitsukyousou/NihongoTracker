import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useSessionTimerStore } from '../../store/sessionTimer';
import { titleCards, useTitleSelection, type CardTitle } from '../../store/titleSelection';
import { mediaSelectionKey } from '../../utils/immersionList';
import { plural } from '../../utils/plural';
import { boxBetween, scrollStep, touches, type Box, type Point } from '../../utils/selectionBox';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';

/** A shorter move of the pointer is a click. */
const DRAG_START = 6;
/** A press on these belongs to them, also on a card. */
const CONTROLS =
  'button, input, select, textarea, label, summary, iframe, header, dialog, .modal, [contenteditable="true"], [role="menu"], [role="listbox"]';

function startsBox(event: PointerEvent): boolean {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.button !== 0 || event.pointerType === 'touch' || useTitleSelection.getState().isBusy) return false;
  const target = event.target as Element;
  const isOnCard = [...titleCards.keys()].some((card) => card.contains(target));
  const control = target.closest<HTMLElement>(CONTROLS);
  // While the owner selects titles in the list, a card is a label itself.
  if (titleCards.size === 0 || (control && !titleCards.has(control))) return false;
  // Shift and a press extend a selected text, and open another link in a new window.
  return isOnCard || (!target.closest('a') && (window.getSelection()?.isCollapsed ?? true));
}

const sameKeys = (a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>) =>
  a.size === b.size && [...a.keys()].every((key) => b.has(key));

const inPage = ({ x, y }: Point): Point => ({ x: x + window.scrollX, y: y + window.scrollY });

interface Drag {
  /** The place in the page, which stays when the page scrolls. */
  start: Point;
  /** The place in the window. */
  pointer: Point;
  before: ReadonlyMap<string, CardTitle>;
  isBox: boolean;
  frame: number;
}

/** The box that the owner draws with Shift and the pointer. It adds the cards that it touches. */
function SelectionBox() {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    let drag: Drag | null = null;

    const update = () => {
      if (!drag?.isBox) return;
      const from = { x: drag.start.x - window.scrollX, y: drag.start.y - window.scrollY };
      const next = boxBetween(from, drag.pointer);
      setBox(next);
      const chosen = new Map(drag.before);
      for (const [card, title] of titleCards)
        if (touches(next, card.getBoundingClientRect())) chosen.set(mediaSelectionKey(title), title);
      const { titles, choose } = useTitleSelection.getState();
      if (!sameKeys(titles, chosen)) choose(chosen);
    };
    const scroll = () => {
      if (!drag) return;
      const step = scrollStep(drag.pointer.y, window.innerHeight);
      if (step) window.scrollBy({ top: step, behavior: 'instant' });
      drag.frame = requestAnimationFrame(scroll);
    };
    const end = () => {
      if (!drag) return;
      cancelAnimationFrame(drag.frame);
      drag = null;
      setBox(null);
    };

    const onPointerDown = (event: PointerEvent) => {
      end();
      if (!startsBox(event)) return;
      const pointer = { x: event.clientX, y: event.clientY };
      drag = { start: inPage(pointer), pointer, before: useTitleSelection.getState().titles, isBox: false, frame: 0 };
    };
    // Without this, the browser selects text or drags the link of the card.
    const onMouseDown = (event: MouseEvent) => drag && event.preventDefault();
    const onPointerMove = (event: PointerEvent) => {
      if (!drag) return;
      if (!(event.buttons & 1)) return end();
      drag.pointer = { x: event.clientX, y: event.clientY };
      if (!drag.isBox) {
        const now = inPage(drag.pointer);
        if (Math.hypot(now.x - drag.start.x, now.y - drag.start.y) < DRAG_START) return;
        drag.isBox = true;
        drag.frame = requestAnimationFrame(scroll);
      }
      update();
    };
    const onPointerUp = () => {
      if (drag?.isBox) skipNextClick();
      end();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !drag?.isBox) return;
      event.preventDefault();
      event.stopPropagation();
      useTitleSelection.getState().choose(drag.before);
      window.addEventListener('pointerup', skipNextClick, { once: true });
      end();
    };

    const stop = new AbortController();
    const { signal } = stop;
    window.addEventListener('pointerdown', onPointerDown, { signal, capture: true });
    window.addEventListener('mousedown', onMouseDown, { signal, capture: true });
    window.addEventListener('pointermove', onPointerMove, { signal });
    window.addEventListener('pointerup', onPointerUp, { signal });
    window.addEventListener('pointercancel', end, { signal });
    window.addEventListener('blur', end, { signal });
    window.addEventListener('scroll', update, { signal, passive: true });
    window.addEventListener('keydown', onKeyDown, { signal, capture: true });
    return () => {
      stop.abort();
      end();
    };
  }, []);

  if (!box) return null;
  return createPortal(
    <div
      data-testid="selection-box"
      className="pointer-events-none fixed z-50 border border-primary bg-primary/15"
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
    />,
    document.body
  );
}

/** The click after a box would open or choose the card below the pointer. */
function skipNextClick() {
  const stop = new AbortController();
  const skip = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', skip, { signal: stop.signal, capture: true });
  setTimeout(() => stop.abort());
}

/** Says how many titles are chosen, because they can be outside of the window or on another page of results. */
function SelectionBar() {
  const { titles, isBusy, hasOwnBar, clear } = useTitleSelection();
  const hasSession = useSessionTimerStore(({ state }) => state !== null);
  const count = titles.size;
  const hasTitles = count > 0;

  useEffect(() => {
    if (!hasTitles) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if (useTitleSelection.getState().isBusy) return;
      if ((event.target as Element).closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open], .modal-open, [role="menu"], [role="listbox"]')) return;
      clear();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasTitles, clear]);

  if (!hasTitles || hasOwnBar) return null;
  const text = `${count} ${plural(count, 'title', 'titles')}`;
  return (
    <div
      role="status"
      className={`surface-raised fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-sm shadow-lg ${hasSession ? 'bottom-38 md:bottom-22' : 'bottom-20 md:bottom-4'}`}
    >
      {isBusy && <Spinner size="xs" />}
      <span className="whitespace-nowrap font-medium">{isBusy ? `Updating ${text}` : `${text} selected`}</span>
      <Button appearance="ghost" size="sm" disabled={isBusy} onClick={clear}>
        Clear
      </Button>
    </div>
  );
}

/** Chooses titles on any page with cards. The choice ends when the owner leaves the page. */
export default function TitleSelection() {
  const { pathname } = useLocation();
  useEffect(() => () => useTitleSelection.getState().clear(), [pathname]);
  return (
    <>
      <SelectionBox />
      <SelectionBar />
    </>
  );
}
