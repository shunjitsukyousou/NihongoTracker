import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { deleteOwnTitleFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { getMediaDisplayTitle } from '../utils/mediaTitle';
import OwnTitleModal from './OwnTitleModal';
import Button from './ui/Button';

/** Changes or deletes a title that the owner added by hand. */
export default function OwnTitleActions({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const remove = useMutation({
    mutationFn: () => deleteOwnTitleFn(media.contentId),
    onSuccess: () => {
      navigate('/', { replace: true });
      queryClient.removeQueries({ queryKey: ['media', media.contentId, media.type] });
      void queryClient.invalidateQueries();
      toast.success('Title deleted');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const askToDelete = async () => {
    const text = `Delete "${getMediaDisplayTitle(media)}"? Its cover, status, nicknames, plan, and program link go too.`;
    if (await confirmDialog(text, { title: 'Delete title', confirmLabel: 'Delete', destructive: true })) remove.mutate();
  };

  return (
    <>
      <Button appearance="outline" block onClick={() => setEditing(true)}>
        <Pencil className="h-4 w-4" />
        Edit title
      </Button>
      <Button variant="error" appearance="outline" block loading={remove.isPending} onClick={() => void askToDelete()}>
        {!remove.isPending && <Trash2 className="h-4 w-4" />}
        Delete title
      </Button>
      {editing && <OwnTitleModal media={media} onClose={() => setEditing(false)} />}
    </>
  );
}
