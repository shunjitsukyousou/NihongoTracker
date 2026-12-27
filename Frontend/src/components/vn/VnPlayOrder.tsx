import type { CSSProperties } from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical } from 'lucide-react';
import type { VnRouteActions } from '../../hooks/useVnRoutes';
import type { IVnRoute, IVnRoutesResponse } from '../../types';
import { safeRouteLabel } from '../../utils/vnRoutes';

interface VnPlayOrderProps {
  data: IVnRoutesResponse;
  actions: VnRouteActions;
  showSpoilers: boolean;
}

/** The routes in the order to play them. The owner moves them. */
export default function VnPlayOrder({ data, actions, showSpoilers }: VnPlayOrderProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const { routes, nextRouteId } = data;
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const place = (id: unknown) => routes.findIndex((route) => route._id === id);
    actions.reorder.mutate(arrayMove(routes, place(active.id), place(over.id)));
  };
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Order to play</h2>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={routes.map((route) => route._id)} strategy={verticalListSortingStrategy}>
          <ol className="flex max-w-xl flex-col gap-2">
            {routes.map((route, index) => (
              <Row
                key={route._id}
                route={route}
                name={`${index + 1}. ${safeRouteLabel(route, showSpoilers)}`}
                isNext={route._id === nextRouteId}
                disabled={actions.reorder.isPending}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function Row({ route, name, isNext, disabled }: { route: IVnRoute; name: string; isNext: boolean; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: route._id, disabled });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <li ref={setNodeRef} style={style} className="surface-muted flex items-center gap-3 p-3">
      <button
        type="button"
        className="cursor-grab touch-none text-base-content/70 active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={`Move ${name}`}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      {isNext && <span className="badge badge-primary badge-sm">Next</span>}
      {route.completedByMe && (
        <span className="badge badge-success badge-sm" title="Finished">
          <Check className="h-3 w-3" />
        </span>
      )}
    </li>
  );
}
