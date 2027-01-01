import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NotebookText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { addCharacterPageFn, getNotePagesFn } from '../../api/notesApi';
import { useNotebook } from '../../hooks/useNotebook';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';

/** Opens the note page of a character, or makes it. It shows only for a title with story notes. */
export default function CharacterPageButton({ title: { type, mediaId }, characterId }: { title: { type: string; mediaId: string }; characterId: string }) {
  const notebook = { type, mediaId };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isOn = useNotebook(notebook).data?.isOn ?? false;
  const pages = useQuery({ queryKey: ['notes', 'pages', notebook], queryFn: () => getNotePagesFn(notebook), enabled: isOn });
  const open = useMutation({
    // The server gives the page that exists already.
    mutationFn: () => addCharacterPageFn(notebook, characterId),
    onSuccess: (page) => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      navigate(`/notes/${page._id}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  if (!isOn || !pages.data) return null;
  const hasPage = pages.data.some((page) => page.characterId === characterId);
  return (
    <Button size="sm" appearance="outline" className="self-start" loading={open.isPending} onClick={() => open.mutate()}>
      <NotebookText className="h-4 w-4" />
      {hasPage ? 'Open note page' : 'Make note page'}
    </Button>
  );
}
