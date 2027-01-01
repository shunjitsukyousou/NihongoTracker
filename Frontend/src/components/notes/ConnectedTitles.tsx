import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { toast } from 'react-toastify';
import { connectNotebookFn, type IConnectedTitle } from '../../api/notesApi';
import { notebookKey } from '../../hooks/useNotebook';
import { getApiErrorMessage } from '../../utils/apiError';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { notesPath, type Notebook } from '../../utils/notebooks';
import { ChooseTitle } from '../title/ChooseTitles';
import Button from '../ui/Button';

/** The titles whose pages the suggestions of this one show too. */
export default function ConnectedTitles({ notebook, titles }: { notebook: Notebook & { mediaId: string }; titles: IConnectedTitle[] }) {
  const queryClient = useQueryClient();
  const [isChoosing, setIsChoosing] = useState(false);
  const connect = useMutation({
    mutationFn: ({ other, isConnected }: { other: { type: string; mediaId: string }; isConnected: boolean }) =>
      connectNotebookFn(notebook, other, isConnected),
    onSuccess: (saved) => {
      queryClient.setQueryData(notebookKey(notebook), saved);
      setIsChoosing(false);
      // The other title has the connection too.
      return queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <section className="min-w-0 space-y-2" aria-labelledby="connected-titles">
      <h2 id="connected-titles" className="text-sm font-semibold">Connected stories</h2>
      {titles.length > 0 && (
        <ul className="space-y-1">
          {titles.map(({ type, mediaId, media, isSeries }) => {
            const name = getMediaDisplayTitle(media, 'Unknown title');
            return (
              <li key={`${type}:${mediaId}`} className="flex min-h-8 items-center gap-1 text-sm">
                <Link to={notesPath({ type, mediaId })} className="link link-hover min-w-0 flex-1 truncate" lang={titleLang(media)}>{name}</Link>
                {isSeries ? (
                  <span className="text-xs text-base-content/70">Same series</span>
                ) : (
                  <Button
                    size="xs"
                    appearance="ghost"
                    shape="square"
                    aria-label={`Disconnect ${name}`}
                    disabled={connect.isPending}
                    onClick={() => connect.mutate({ other: { type, mediaId }, isConnected: false })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button size="sm" appearance="ghost" onClick={() => setIsChoosing(true)}>
        <Plus className="h-4 w-4" />
        Connect a story
      </Button>
      {isChoosing && (
        <ChooseTitle
          onClose={() => setIsChoosing(false)}
          onPick={(title) => {
            if (title.type === notebook.type && title.contentId === notebook.mediaId) toast.info('This is the same title');
            else connect.mutate({ other: { type: title.type, mediaId: title.contentId }, isConnected: true });
          }}
        />
      )}
    </section>
  );
}
