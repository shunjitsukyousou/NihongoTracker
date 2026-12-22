import { useState } from 'react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { orderStemSectionsFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import { groupSections, sortByOrder } from '../outline';
import { useStemChange } from '../queries';
import type { StemResourceDetail, StemSection } from '../types';

/** Changes the order of the chapters, and of the sections inside each chapter. */
export default function SectionOrder({ resource, onClose }: { resource: StemResourceDetail; onClose: () => void }) {
  const [order, setOrder] = useState(() => resource.sections.map((section) => section._id));
  const save = useStemChange((ids: string[]) => orderStemSectionsFn(resource._id, ids), { onSuccess: onClose });
  const groups = groupSections(sortByOrder(resource.sections, order));

  /** Moves a section to the place of a sibling, and keeps the rest. */
  const move = (siblings: StemSection[], from: number, to: number) => {
    const moved = arrayMove(siblings, from, to);
    const isChapter = !siblings[from].parent;
    const next = isChapter
      ? moved.flatMap((chapter) => [chapter, ...(groups.find((group) => group.chapter._id === chapter._id)?.sections ?? [])])
      : groups.flatMap((group) => [group.chapter, ...(group.chapter._id === siblings[from].parent ? moved : group.sections)]);
    setOrder(next.map((section) => section._id));
  };

  return (
    <div className="space-y-4">
      <div className="surface p-2">
        <SortableList siblings={groups.map((group) => group.chapter)} onMove={move}>
          {(chapter) => {
            const sections = groups.find((group) => group.chapter._id === chapter._id)?.sections ?? [];
            return (
              sections.length > 0 && (
                <div className="ml-8 border-l border-base-300 pl-2">
                  <SortableList siblings={sections} onMove={move} />
                </div>
              )
            );
          }}
        </SortableList>
      </div>
      <div className="flex justify-end gap-2">
        <Button appearance="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          loading={save.isPending}
          onClick={() => save.mutate(groups.flatMap((group) => [group.chapter, ...group.sections]).map((section) => section._id))}
        >
          Save order
        </Button>
      </div>
    </div>
  );
}

function SortableList({
  siblings,
  onMove,
  children,
}: {
  siblings: StemSection[];
  onMove: (siblings: StemSection[], from: number, to: number) => void;
  children?: (section: StemSection) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const place = (id: unknown) => siblings.findIndex((section) => section._id === id);
    if (over && active.id !== over.id) onMove(siblings, place(active.id), place(over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={siblings.map((section) => section._id)} strategy={verticalListSortingStrategy}>
        <ul>
          {siblings.map((section, index) => (
            <SortableRow
              key={section._id}
              section={section}
              onUp={index > 0 ? () => onMove(siblings, index, index - 1) : undefined}
              onDown={index < siblings.length - 1 ? () => onMove(siblings, index, index + 1) : undefined}
            >
              {children?.(section)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({
  section,
  onUp,
  onDown,
  children,
}: {
  section: StemSection;
  onUp?: () => void;
  onDown?: () => void;
  children?: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: section._id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10 rounded-field bg-base-200 opacity-90' : undefined}
    >
      <div className="flex items-center gap-1 py-0.5">
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="flex h-10 w-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-field text-base-content/70 hover:bg-base-200"
          {...attributes}
          {...listeners}
          aria-label={`Move ${section.name}`}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <span className={section.parent ? 'min-w-0 flex-1 text-sm break-words' : 'min-w-0 flex-1 font-medium break-words'}>
          {section.name}
        </span>
        <button type="button" className={BTN.icon} aria-label={`Move ${section.name} up`} disabled={!onUp} onClick={onUp}>
          <ArrowUp className="h-4 w-4" />
        </button>
        <button type="button" className={BTN.icon} aria-label={`Move ${section.name} down`} disabled={!onDown} onClick={onDown}>
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>
      {children}
    </li>
  );
}
