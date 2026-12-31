import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { addMediaListEntryFn } from '../../api/listsApi';
import type { IMediaList, SearchResultType } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import TitleSearch from '../programs/TitleSearch';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

interface AddTitlesModalProps {
  list: IMediaList;
  onClose: () => void;
}

/** Searches titles and adds each pressed one to the list. It stays open for the next title. */
export default function AddTitlesModal({ list, onClose }: AddTitlesModalProps) {
  const queryClient = useQueryClient();
  const chosen = useMemo(
    () => new Set((list.entries ?? []).map(({ mediaType, mediaId }) => `${mediaType}:${mediaId}`)),
    [list.entries]
  );
  const add = useMutation({
    mutationFn: ({ type, contentId }: SearchResultType) =>
      addMediaListEntryFn(list._id, { mediaType: type, mediaId: contentId }),
    onSuccess: () => {
      for (const key of ['mediaLists', 'userMediaLists', 'myMediaLists']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      // The search waits for the new list, so a second press cannot add the same title again.
      return queryClient.invalidateQueries({ queryKey: ['mediaList', list._id] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Could not add the title')),
  });

  return (
    <Modal
      open
      size="lg"
      title="Add titles"
      onClose={onClose}
      actions={<Button appearance="ghost" onClick={onClose}>Done</Button>}
    >
      <TitleSearch
        query=""
        initialType={list.entries?.[list.entries.length - 1]?.mediaType}
        withChannels
        emptyText="No titles found. Try another search."
        disabled={add.isPending}
        chosen={chosen}
        onPick={(media) => add.mutate(media)}
      />
    </Modal>
  );
}
