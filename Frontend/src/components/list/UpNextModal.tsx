import type { CSSProperties } from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpToLine, GripVertical } from 'lucide-react';
import { toast } from 'react-toastify';
import { getUpNextFn, saveUpNextFn, UP_NEXT_KEY, type NextTitle, type UpNext } from '../../api/upNextApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useStartTitle } from '../../hooks/useStartTitle';
import { getApiErrorMessage } from '../../utils/apiError';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import QueryError from '../ui/QueryError';

const keyOf = ({ type, contentId }: NextTitle) => `${type}:${contentId}`;

/** The planned titles in the order to start them. The owner moves them. */
export default function UpNextModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: UP_NEXT_KEY, queryFn: getUpNextFn, enabled: open, meta: { silentError: true } });
  const start = useStartTitle(onClose);
  const show = (titles: NextTitle[]) =>
    queryClient.setQueryData<UpNext>(UP_NEXT_KEY, (before) => before && { ...before, titles });
  const save = useMutation({
    mutationFn: saveUpNextFn,
    // The row stays where the owner put it, without a jump back.
    onMutate: async (titles) => {
      await queryClient.cancelQueries({ queryKey: UP_NEXT_KEY });
      show(titles);
    },
    onSuccess: ({ titles }) => show(titles),
    onError: (error) => {
      toast.error(getApiErrorMessage(error));
      void query.refetch();
    },
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const titles = query.data?.titles ?? [];
  const move = (from: number, to: number) => save.mutate(arrayMove(titles, from, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const place = (id: unknown) => titles.findIndex((title) => keyOf(title) === id);
    move(place(active.id), place(over.id));
  };

  const content = () => {
    if (query.isError && !query.data)
      return <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
    if (!query.data) return <div className="skeleton h-32 rounded-box" />;
    if (!titles.length) return <p className="py-6 text-center text-base-content/70">Titles with the status Planning appear here.</p>;
    return (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={titles.map(keyOf)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2" aria-label="Up next">
            {titles.map((title, index) => (
              <Row
                key={keyOf(title)}
                media={title}
                place={index + 1}
                disabled={save.isPending || start.isPending}
                onTop={() => move(index, 0)}
                onStart={() => start.mutate(title)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    );
  };
  return (
    <Modal open={open} onClose={onClose} title="Up next">
      {content()}
    </Modal>
  );
}

function Row({
  media, place, disabled, onTop, onStart,
}: {
  media: NextTitle; place: number; disabled: boolean; onTop: () => void; onStart: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: keyOf(media), disabled });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  const title = getMediaDisplayTitle(media);
  return (
    <li ref={setNodeRef} style={style} className="surface-muted flex items-center gap-2 p-2">
      <button
        type="button"
        className="cursor-grab touch-none p-1 text-base-content/70 active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={`Move ${title}`}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="w-6 text-center text-sm text-base-content/70 tabular-nums">{place}</span>
      <MediaCover type={media.type} media={media} className="h-14 w-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={title} lang={titleLang(media)}>{title}</p>
        <p className="text-sm text-base-content/70">{MEDIA_TYPE_LABELS[media.type]}</p>
      </div>
      {place > 1 && (
        <Button appearance="ghost" size="sm" shape="square" title="Move to the top" aria-label={`Move ${title} to the top`} disabled={disabled} onClick={onTop}>
          <ArrowUpToLine className="h-4 w-4" />
        </Button>
      )}
      <Button size="sm" aria-label={`Start ${title}`} disabled={disabled} onClick={onStart}>Start</Button>
    </li>
  );
}
