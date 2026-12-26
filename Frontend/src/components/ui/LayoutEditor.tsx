import type { CSSProperties } from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, EyeOff, GripVertical } from 'lucide-react';
import type { BlockLayout, BlockMeta } from '../../utils/blockLayout';
import Button from './Button';

/** The list to move and hide the blocks of a page. */
export default function LayoutEditor<Id extends string>({ blocks, layout, onChange }: {
  blocks: BlockMeta<Id>[];
  layout: BlockLayout<Id>[];
  onChange: (next: BlockLayout<Id>[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const place = (id: unknown) => layout.findIndex((block) => block.id === id);
    if (place(active.id) >= 0 && place(over.id) >= 0) onChange(arrayMove(layout, place(active.id), place(over.id)));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={layout.map(({ id }) => id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2">
          {layout.map(({ id, visible }) => {
            const block = blocks.find((other) => other.id === id);
            if (!block) return null;
            return (
              <Row
                key={id}
                block={block}
                visible={visible}
                onToggle={() => onChange(layout.map((item) => (item.id === id ? { ...item, visible: !visible } : item)))}
              />
            );
          })}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function Row({ block, visible, onToggle }: { block: BlockMeta; visible: boolean; onToggle: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const style: CSSProperties = {
    // Only the place changes. The rows can have different heights, and a scale would bend them.
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  const name = `${visible ? 'Hide' : 'Show'} ${block.label}`;
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-lg border border-base-300 bg-base-100 p-3 ${visible ? '' : 'opacity-60'}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-base-content/70 active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={`Move ${block.label}`}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <span className="block truncate font-medium">{block.label}</span>
        {block.description && <p className="text-xs text-base-content/70">{block.description}</p>}
      </div>
      <Button appearance="ghost" size="sm" shape="square" title={name} aria-label={name} onClick={onToggle}>
        {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-base-content/70" />}
      </Button>
    </li>
  );
}
