import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  Pencil,
  Plus,
  Save,
  Trash,
  X,
} from 'lucide-react';
import {
  deleteMediaListFn,
  getMediaListFn,
  updateMediaListFn,
} from '../api/listsApi';
import { IMediaListEntry } from '../types';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { getLogTypeLabel } from '../utils/logTypes';
import UserAvatar from '../components/UserAvatar';
import CompareLink from '../components/title/CompareLink';
import TitleStatsLink from '../components/title/TitleStatsLink';
import { useOwnTitles } from '../hooks/useOwnTitles';
import AddTitlesModal from '../components/lists/AddTitlesModal';
import FilledList from '../components/lists/FilledList';
import MediaListFormModal, {
  MediaListFormValues,
} from '../components/MediaListFormModal';
import Loader from '../components/Loader';
import { confirmDialog } from '../utils/confirmDialog';
import { filterTexts } from '../utils/listFilter';
import { plural } from '../utils/plural';

interface EntryRowProps {
  entry: IMediaListEntry;
  index: number;
  isRanked: boolean;
  isEditing: boolean;
  noteDraft: string;
  onNoteChange: (value: string) => void;
  onRemove: () => void;
}

function EntryRow({
  entry,
  index,
  isRanked,
  isEditing,
  noteDraft,
  onNoteChange,
  onRemove,
}: EntryRowProps) {
  const id = `${entry.mediaType}:${entry.mediaId}`;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !isEditing });

  const media = entry.media;
  const title = getMediaDisplayTitle(media);
  const mediaTypeLabel = getLogTypeLabel(entry.mediaType);

  const content = (
    <>
      {isRanked && (
        <span className="text-lg font-bold text-base-content/70 w-8 text-center shrink-0">
          {index + 1}
        </span>
      )}
      <img
        src={media?.contentImage || media?.coverImage}
        alt=""
        loading="lazy"
        className="w-12 h-16 object-cover rounded shrink-0 bg-base-300"
      />
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate" lang={titleLang(media)}>{title}</p>
        <p className="text-xs text-base-content/70">
          {mediaTypeLabel
            ? mediaTypeLabel
            : entry.mediaType}
        </p>
        {!isEditing && entry.note && (
          <p className="text-sm text-base-content/80 mt-1 whitespace-pre-wrap">
            {entry.note}
          </p>
        )}
      </div>
    </>
  );

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
      className="surface p-3 flex flex-col gap-2"
    >
      <div className="flex items-center gap-3">
        {isEditing && (
          <button
            type="button"
            className="btn btn-ghost btn-xs cursor-grab"
            aria-label="Reorder entry"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}

        {isEditing || !media ? (
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {content}
          </div>
        ) : (
          <Link
            to={`/${media.type}/${media.contentId}`}
            className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-80"
          >
            {content}
          </Link>
        )}

        {isEditing && (
          <button
            type="button"
            className="btn btn-ghost btn-xs text-error"
            onClick={onRemove}
            aria-label="Remove entry"
          >
            <Trash className="w-4 h-4" />
          </button>
        )}
      </div>

      {isEditing && (
        <input
          className="input input-sm w-full"
          placeholder="Why is this on the list? (optional)"
          maxLength={500}
          value={noteDraft}
          onChange={(e) => onNoteChange(e.target.value)}
        />
      )}
    </li>
  );
}

function MediaListDetailScreen() {
  const { listId } = useParams<{ listId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isEditing, setIsEditing] = useState(false);
  const [draftEntries, setDraftEntries] = useState<IMediaListEntry[]>([]);
  const [showMetaModal, setShowMetaModal] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['mediaList', listId],
    queryFn: () => getMediaListFn(listId as string),
    enabled: !!listId,
    // Each answer looks for the length of some more titles.
    refetchInterval: ({ state }) => (state.data?.list.waiting ? 5000 : false),
  });

  const list = data?.list;

  useEffect(() => {
    if (list?.entries) setDraftEntries(list.entries);
  }, [list?.entries]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const entryIds = useMemo(
    () => draftEntries.map((entry) => `${entry.mediaType}:${entry.mediaId}`),
    [draftEntries]
  );

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['mediaList', listId] });
    void queryClient.invalidateQueries({ queryKey: ['mediaLists'] });
    void queryClient.invalidateQueries({ queryKey: ['userMediaLists'] });
  }

  const saveEntries = useMutation({
    mutationFn: () =>
      updateMediaListFn(listId as string, {
        entries: draftEntries.map((entry) => ({
          mediaId: entry.mediaId,
          mediaType: entry.mediaType,
          note: entry.note,
        })),
      }),
    onSuccess: () => {
      setIsEditing(false);
      refresh();
      toast.success('List updated');
    },
    onError: () => toast.error('Could not save the list'),
  });

  const saveMeta = useMutation({
    mutationFn: (values: MediaListFormValues) =>
      updateMediaListFn(listId as string, values),
    onSuccess: () => {
      setShowMetaModal(false);
      refresh();
      toast.success('List updated');
    },
    onError: () => toast.error('Could not update the list'),
  });

  const removeList = useMutation({
    mutationFn: () => deleteMediaListFn(listId as string),
    onSuccess: () => {
      toast.success('List deleted');
      navigate('/lists');
    },
    onError: () => toast.error('Could not delete the list'),
  });

  const { titles: ownTitles } = useOwnTitles();

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setDraftEntries((prev) => {
      const oldIndex = prev.findIndex(
        (entry) => `${entry.mediaType}:${entry.mediaId}` === active.id
      );
      const newIndex = prev.findIndex(
        (entry) => `${entry.mediaType}:${entry.mediaId}` === over.id
      );
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }

  if (isLoading) return <Loader />;

  if (error || !list) {
    return (
      <div className="min-h-screen bg-base-200 pt-28 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-2xl font-bold mb-2">
            List unavailable
          </h1>
          <p className="text-base-content/70">
            This list does not exist.
          </p>
          <Link to="/lists" className="btn btn-primary mt-6">
            Browse lists
          </Link>
        </div>
      </div>
    );
  }

  const entries = isEditing ? draftEntries : (list.entries ?? []);
  const loggedTitles = (list.entries ?? []).flatMap(({ mediaType, mediaId }) => ownTitles.get(`${mediaType}:${mediaId}`) ?? []);

  return (
    <div className="min-h-screen bg-base-200 pt-28 pb-16 px-4">
      <div className="max-w-3xl mx-auto">
        <header className="mb-6">
          <div className="flex items-start gap-3 flex-wrap">
            <h1 className="text-3xl font-bold flex-1 min-w-0 break-words">
              {list.title}
            </h1>
            {list.filter && <span className="badge badge-ghost">Fills itself</span>}
            {list.isRanked && !list.filter && (
              <span className="badge badge-ghost">
                Ranked
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-3">
            <UserAvatar
              username={list.user?.username}
              avatar={list.user?.avatar}
              containerClassName="w-8 h-8 rounded-full"
            />
            <Link
              to={`/user/${list.user?.username}`}
              className="font-medium hover:underline"
            >
              {list.user?.username}
            </Link>
            <span className="text-sm text-base-content/70">
              · {`${list.entryCount} ${plural(list.entryCount, 'item', 'items')}`}
            </span>
          </div>

          {list.filter && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filter">
              {(filterTexts(list.filter).length ? filterTexts(list.filter) : ['All your titles']).map((text) => (
                <li key={text} className="badge badge-soft h-auto py-1 text-left">{text}</li>
              ))}
            </ul>
          )}

          {list.description && (
            <p className="mt-4 whitespace-pre-wrap text-base-content/80">
              {list.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 mt-5">
            {!isEditing && (
              <>
                {!list.filter && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setIsAdding(true)}
                  >
                    <Plus className="w-4 h-4" /> Add titles
                  </button>
                )}
                <TitleStatsLink titles={loggedTitles} />
                <CompareLink titles={loggedTitles} />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowMetaModal(true)}
                >
                  <Pencil className="w-4 h-4" /> {list.filter ? 'Edit list and filter' : 'Edit details'}
                </button>
                {!list.filter && <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setIsEditing(true)}
                >
                  <GripVertical className="w-4 h-4" />{' '}
                  Reorder items
                </button>}
                <button
                  type="button"
                  className="btn btn-error btn-outline btn-sm"
                  onClick={async () => {
                    const confirmed = await confirmDialog(
                      `Delete the list "${list.title}"? This cannot be undone.`,
                      {
                        destructive: true,
                        confirmLabel: 'Delete',
                      },
                    );
                    if (confirmed) removeList.mutate();
                  }}
                  disabled={removeList.isPending}
                >
                  <Trash className="w-4 h-4" /> Delete
                </button>
              </>
            )}

            {isEditing && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => saveEntries.mutate()}
                  disabled={saveEntries.isPending}
                >
                  <Save className="w-4 h-4" /> Save changes
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setDraftEntries(list.entries ?? []);
                    setIsEditing(false);
                  }}
                >
                  <X className="w-4 h-4" /> Cancel
                </button>
              </>
            )}
          </div>
        </header>

        {list.filter ? (
          <FilledList list={list} />
        ) : entries.length === 0 ? (
          <p className="text-base-content/70">This list is empty.</p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={entryIds}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-2">
                {entries.map((entry, index) => (
                  <EntryRow
                    key={`${entry.mediaType}:${entry.mediaId}`}
                    entry={entry}
                    index={index}
                    isRanked={list.isRanked}
                    isEditing={isEditing}
                    noteDraft={entry.note ?? ''}
                    onNoteChange={(value) =>
                      setDraftEntries((prev) =>
                        prev.map((item) =>
                          item.mediaId === entry.mediaId &&
                          item.mediaType === entry.mediaType
                            ? { ...item, note: value }
                            : item
                        )
                      )
                    }
                    onRemove={() =>
                      setDraftEntries((prev) =>
                        prev.filter(
                          (item) =>
                            !(
                              item.mediaId === entry.mediaId &&
                              item.mediaType === entry.mediaType
                            )
                        )
                      )
                    }
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {isAdding && <AddTitlesModal list={list} onClose={() => setIsAdding(false)} />}
      <MediaListFormModal
        open={showMetaModal}
        list={list}
        isSubmitting={saveMeta.isPending}
        onClose={() => setShowMetaModal(false)}
        onSubmit={(values) => saveMeta.mutate(values)}
      />
    </div>
  );
}

export default MediaListDetailScreen;
