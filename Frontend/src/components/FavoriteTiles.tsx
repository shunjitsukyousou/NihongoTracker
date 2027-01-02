import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Info, NotebookPen, Pencil, PencilLine, Save, X } from 'lucide-react';
import ModalBackdrop from './ui/ModalBackdrop';

/** A favorite title or character as the profile shows it. */
export interface FavoriteTile {
  key: string;
  name: string;
  lang?: string;
  image?: string | null;
  blur: boolean;
  note?: string;
}

function TileImage({ tile }: { tile: FavoriteTile }) {
  return tile.image ? (
    <img
      src={tile.image}
      alt={tile.name}
      loading="lazy"
      className={`w-full h-full object-cover ${tile.blur ? 'blur-md' : ''}`}
    />
  ) : (
    <div className="flex items-center justify-center w-full h-full text-xs text-base-content/70 p-2 text-center" lang={tile.lang}>
      {tile.name}
    </div>
  );
}

// ─── Read-only tile ──────────────────────────────────────────────────────────

export function FavoriteTileLink({
  tile,
  to,
  onShow,
  onHide,
}: {
  tile: FavoriteTile;
  /** The page behind the tile. Without it, the tile is no link. */
  to?: string;
  onShow: (key: string, anchor: HTMLElement | null) => void;
  onHide: () => void;
}) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const show = () => onShow(tile.key, anchorRef.current);

  const body = (
    <div
      ref={anchorRef}
      className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-base-300 ring-1 ring-base-content/10"
    >
      <TileImage tile={tile} />

      {/* Info / note button: the tap target for touch devices */}
      <button
        type="button"
        className={`absolute top-1 right-1 rounded-full p-1 shadow-sm ${
          tile.note
            ? 'bg-primary text-primary-content'
            : 'bg-base-100/85 text-base-content/70'
        }`}
        aria-label={tile.note ? 'View note and info' : 'View info'}
        onClick={(e) => {
          // Do not navigate the wrapping Link. Toggle the popover instead.
          e.preventDefault();
          e.stopPropagation();
          show();
        }}
      >
        {tile.note ? <NotebookPen className="w-3 h-3" /> : <Info className="w-3 h-3" />}
      </button>
    </div>
  );

  const handlers = {
    className: 'group relative block min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-primary',
    onMouseEnter: show,
    onMouseLeave: onHide,
    onFocus: show,
    onBlur: onHide,
  };

  return to ? (
    <Link to={to} {...handlers}>
      {body}
    </Link>
  ) : (
    <div tabIndex={0} {...handlers}>
      {body}
    </div>
  );
}

// ─── Shared viewport-clamped popover ─────────────────────────────────────────

export function FavoritePopover({
  tile,
  rect,
  onClose,
  children,
}: {
  tile: FavoriteTile;
  rect: DOMRect;
  onClose: () => void;
  children?: ReactNode;
}) {
  useEffect(() => {
    const close = () => onClose();
    const onPointerDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement;
      if (
        !el.closest('[data-fav-popover]') &&
        !el.closest('button[aria-label^="View"]')
      )
        onClose();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  const WIDTH = 224;
  const MARGIN = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Prefer the right side of the cover. Flip to the left when it would overflow.
  let left = rect.right + MARGIN;
  if (left + WIDTH > vw - MARGIN) {
    left = Math.max(MARGIN, rect.left - MARGIN - WIDTH);
  }
  // Align to the cover's top, clamped to the viewport.
  const top = Math.max(MARGIN, Math.min(rect.top, vh - MARGIN));
  const style: React.CSSProperties = {
    left,
    top,
    width: WIDTH,
    maxHeight: vh - top - MARGIN,
    overflowY: 'auto',
  };

  return (
    <div data-fav-popover className="fixed z-50" style={style}>
      <div className="surface p-3 text-left">
        <p className="font-semibold text-sm leading-tight" lang={tile.lang}>
          {tile.name}
        </p>
        {children}
        {tile.note && (
          <blockquote className="mt-2 border-l-2 border-primary pl-2 text-xs italic text-base-content/80 whitespace-pre-wrap">
            {tile.note}
          </blockquote>
        )}
      </div>
    </div>
  );
}

// ─── Editable / sortable tiles ───────────────────────────────────────────────

function SortableTile({
  tile,
  onRemove,
  onEditNote,
}: {
  tile: FavoriteTile;
  onRemove: () => void;
  onEditNote: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tile.key });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // Keep a button press from starting a drag on the surrounding card.
  const stopDrag = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div ref={setNodeRef} style={style} className="w-24 shrink-0">
      {/* Whole card is the drag handle */}
      <div
        className="relative rounded-lg cursor-grab active:cursor-grabbing touch-none"
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
      >
        <div className="aspect-[3/4] w-full rounded-lg overflow-hidden bg-base-300 ring-1 ring-base-content/10">
          <TileImage tile={tile} />
        </div>

        <button
          type="button"
          className={`absolute top-1 left-1 rounded-full p-1 shadow-sm ${
            tile.note
              ? 'bg-primary text-primary-content'
              : 'bg-base-100/80 text-base-content/70'
          }`}
          aria-label="Edit note"
          onPointerDown={stopDrag}
          onClick={onEditNote}
        >
          <PencilLine className="w-3 h-3" />
        </button>

        <button
          type="button"
          className="absolute top-1 right-1 bg-error text-error-content rounded-full p-0.5 shadow-sm"
          aria-label="Remove favorite"
          onPointerDown={stopDrag}
          onClick={onRemove}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="mt-1 text-xs truncate" title={tile.name} lang={tile.lang}>
        {tile.name}
      </p>
    </div>
  );
}

/** The tiles in the edit mode. `children` come after the tiles, such as a button that adds one. */
export function FavoriteTileEditor({
  tiles,
  onMove,
  onRemove,
  onNote,
  children,
}: {
  tiles: FavoriteTile[];
  onMove: (from: number, to: number) => void;
  onRemove: (key: string) => void;
  onNote: (key: string, note: string) => void;
  children?: ReactNode;
}) {
  const [noteKey, setNoteKey] = useState<string | null>(null);
  const noteTile = tiles.find((tile) => tile.key === noteKey);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = tiles.findIndex((tile) => tile.key === active.id);
    const to = tiles.findIndex((tile) => tile.key === over.id);
    if (from !== -1 && to !== -1) onMove(from, to);
  }

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={tiles.map((tile) => tile.key)} strategy={rectSortingStrategy}>
          <div className="flex flex-wrap gap-3">
            {tiles.map((tile) => (
              <SortableTile
                key={tile.key}
                tile={tile}
                onRemove={() => onRemove(tile.key)}
                onEditNote={() => setNoteKey(tile.key)}
              />
            ))}
            {children}
          </div>
        </SortableContext>
      </DndContext>
      {noteTile && (
        <NoteModal
          tile={noteTile}
          onClose={() => setNoteKey(null)}
          onSave={(note) => onNote(noteTile.key, note)}
        />
      )}
    </>
  );
}

// ─── Note modal ──────────────────────────────────────────────────────────────

export function NoteModal({
  tile,
  onClose,
  onSave,
}: {
  tile: FavoriteTile;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(tile.note ?? '');

  return (
    <div className="modal modal-bottom sm:modal-middle modal-open">
      <div className="modal-box">
        <h3 className="font-bold text-lg flex items-center gap-2">
          <NotebookPen className="w-5 h-5" />
          Note
        </h3>
        <p className="text-sm text-base-content/70 mt-1 truncate" lang={tile.lang}>
          {tile.name}
        </p>
        <textarea
          className="textarea w-full mt-3"
          rows={4}
          maxLength={500}
          placeholder="Why a favorite?"
          value={value}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="text-right text-xs text-base-content/70 mt-1">
          {value.length}/500
        </div>
        <div className="modal-action">
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              onSave(value);
              onClose();
            }}
          >
            <Save className="w-4 h-4" /> Save note
          </button>
        </div>
      </div>
      <ModalBackdrop onClose={onClose} />
    </div>
  );
}

// ─── Card ────────────────────────────────────────────────────────────────────

/** The grid of the tiles, with four beside the activity of the profile. */
export const TILE_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-2';

/** The part of the profile around the tiles, with the buttons of the edit mode. `partTitle` puts it into the card of all favorites. */
export function FavoriteCard({
  title,
  isEditing,
  isSaving,
  partTitle,
  onEdit,
  onCancel,
  onSave,
  children,
}: {
  title: string;
  isEditing: boolean;
  isSaving: boolean;
  /** The short title inside the card of all favorites. Without it, the part is a card of its own. */
  partTitle?: string;
  /** Without it, there is nothing to edit. */
  onEdit?: () => void;
  onCancel: () => void;
  onSave: () => void;
  children: ReactNode;
}) {
  return (
    <section className={partTitle ? undefined : 'surface p-4 sm:p-5'} aria-label={title}>
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          {partTitle ? <h3 className="text-sm text-base-content/70">{partTitle}</h3> : <h2 className="text-lg font-semibold">{title}</h2>}
          {isEditing ? (
            <div className="flex items-center gap-1">
              <button className="btn btn-ghost btn-xs" onClick={onCancel}>
                <X className="w-4 h-4" /> Cancel
              </button>
              <button className="btn btn-primary btn-xs" onClick={onSave} disabled={isSaving}>
                <Save className="w-4 h-4" /> Save
              </button>
            </div>
          ) : (
            onEdit && (
              <button className="btn btn-ghost btn-xs text-base-content/70" onClick={onEdit}>
                <Pencil className="w-4 h-4" /> Edit
              </button>
            )
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
