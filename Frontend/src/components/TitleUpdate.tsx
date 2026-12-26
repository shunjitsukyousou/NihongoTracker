import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { toast } from 'react-toastify';
import { previewTitleUpdateFn, saveTitleUpdateFn, type TitleUpdate as Update } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { titleLang } from '../utils/mediaTitle';
import { readChanges, type ChangeRow } from '../utils/titleUpdate';
import Button from './ui/Button';
import Modal from './ui/Modal';
import QueryError from './ui/QueryError';
import Spinner from './ui/Spinner';

function Picture({ url, label, blur }: { url: string; label: string; blur: string }) {
  if (url === 'None') return <span className="text-sm text-base-content/70">None</span>;
  return (
    <span className="overflow-hidden rounded-box">
      <img src={url} alt={label} className={`max-h-36 max-w-32 object-contain ${blur}`} />
    </span>
  );
}

function Changes({ update, media, blur }: { update: Update; media: IMediaDocument; blur: string }) {
  const { pictures, values, hasOthers } = readChanges(update.changes);
  const count = (characters: number | null) => (characters ? characters.toLocaleString('en-US') : 'None');
  const rows: ChangeRow[] = update.characters
    ? [...values, { label: 'Characters', old: count(update.characters.old), new: count(update.characters.new) }]
    : values;
  return (
    <div className="space-y-4">
      {pictures.map(({ label, old, new: next }) => (
        <div key={label} role="group" aria-label={label}>
          <h3 className="mb-1 text-sm font-medium text-base-content/70">{label}</h3>
          <div className="flex items-center gap-3">
            <Picture url={old} label={`Old ${label.toLowerCase()}`} blur={blur} />
            <ArrowRight className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
            <Picture url={next} label={`New ${label.toLowerCase()}`} blur={blur} />
          </div>
          {label === 'Cover' && media.sourceCover && <p className="mt-1 text-sm">Your own cover stays.</p>}
        </div>
      ))}
      {rows.length > 0 && (
        <table className="table table-sm">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Detail</span></th>
              <th scope="col">Saved</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody lang={titleLang(media)}>
            {rows.map(({ label, old, new: next }) => (
              <tr key={label}>
                <th scope="row" className="font-medium text-base-content/70">{label}</th>
                <td className="break-words">{old}</td>
                <td className="break-words font-medium">{next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {hasOthers && <p className="text-sm">Other details changed too, such as the description or the genres.</p>}
      {update.status && (
        <p className="text-sm text-warning" role="status">
          {update.status === 'completed' ? 'The new length finishes this title.' : 'The new length opens this title again.'}
        </p>
      )}
    </div>
  );
}

/** Each opening asks the source again, because the query goes away with the dialog. */
function UpdateDialog({ media, onClose }: { media: IMediaDocument; onClose: () => void }) {
  const queryClient = useQueryClient();
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);
  const { contentId, type } = media;
  const preview = useQuery({
    queryKey: ['titleUpdate', type, contentId],
    queryFn: () => previewTitleUpdateFn(type, contentId),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    meta: { silentError: true },
  });
  const save = useMutation({
    mutationFn: () => saveTitleUpdateFn(type, contentId),
    onSuccess: () => {
      onClose();
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'titleUpdate' });
      toast.success('Title updated');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const close = () => {
    onClose();
    // The page of the title can show the new number of characters.
    if (preview.data?.characters) void queryClient.invalidateQueries({ queryKey: ['media', contentId, type] });
  };

  const update = preview.data;
  const canSave = Boolean(update?.changes.length);
  const mark = type === 'vn' ? 'isAdultImage' : 'isAdult';
  const isAdult =
    media[mark] || media.sourceCover?.[mark] || update?.changes.some((change) => change.field === mark && change.new === true);
  return (
    <Modal
      open
      onClose={close}
      dismissable={!save.isPending}
      title="Update info"
      actions={
        <>
          <Button appearance="ghost" disabled={save.isPending} onClick={close}>{canSave ? 'Cancel' : 'Close'}</Button>
          {canSave && <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>}
        </>
      }
    >
      {preview.isError ? (
        <QueryError error={preview.error} onRetry={() => void preview.refetch()} retrying={preview.isFetching} />
      ) : !update ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : !update.found ? (
        <p>The source does not have this title anymore. The app keeps the saved info.</p>
      ) : !canSave && !update.characters ? (
        <p>The saved info is up to date.</p>
      ) : (
        <Changes update={update} media={media} blur={isAdult && blurAdult ? 'blur-sm' : ''} />
      )}
    </Modal>
  );
}

/** Reads the info of a title from its source again, and shows the differences before the save. */
export default function TitleUpdate({ media }: { media: IMediaDocument }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button appearance="outline" block onClick={() => setOpen(true)}>
        <RefreshCw className="h-4 w-4" />
        Update info
      </Button>
      {open && <UpdateDialog media={media} onClose={() => setOpen(false)} />}
    </>
  );
}
