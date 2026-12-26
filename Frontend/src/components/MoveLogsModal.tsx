import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, TriangleAlert } from 'lucide-react';
import { toast } from 'react-toastify';
import { moveLogsFn, previewMoveFn, type LogSource } from '../api/moveLogsApi';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import type { ILog, IMediaDocument, SearchResultType } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { invalidateMovedLogs } from '../utils/logQueryInvalidation';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { leftoverText, logCount, misfitText, typeChangeText } from '../utils/moveLogs';
import MediaCover from './home/MediaCover';
import TitleSearch from './programs/TitleSearch';
import Button from './ui/Button';
import Modal from './ui/Modal';
import QueryError from './ui/QueryError';
import Spinner from './ui/Spinner';

const SHOWN_TITLES = 4;

interface TitleRowProps {
  type: ILog['type'];
  media?: IMediaDocument | SearchResultType | null;
  /** The name of logs without a title. */
  name?: string;
  detail?: string;
}

function TitleRow({ type, media, name, detail }: TitleRowProps) {
  return (
    <li className="flex items-center gap-3">
      <MediaCover type={type} media={media} className="h-16 w-11" />
      <div className="min-w-0">
        <p className="font-semibold break-words" lang={titleLang(media)}>
          {getMediaDisplayTitle(media, name || 'Untitled Log')}
        </p>
        <p className="text-sm text-base-content/70">{[MEDIA_TYPE_LABELS[type], detail].filter(Boolean).join(', ')}</p>
      </div>
    </li>
  );
}

interface MoveLogsModalProps {
  source: LogSource;
  title?: string;
  /** The first text of the search. */
  query?: string;
  type?: ILog['type'];
  onClose: () => void;
  onMoved?: (title: SearchResultType) => void;
}

/** Searches the right title, shows what changes, and moves the logs to it. Mount it to open it. */
export default function MoveLogsModal({ source, title = 'Move to another title', query = '', type, onClose, onMoved }: MoveLogsModalProps) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<SearchResultType | null>(null);
  const preview = useQuery({
    queryKey: ['movePreview', source, picked?.type, picked?.contentId],
    queryFn: () => previewMoveFn(source, picked!),
    enabled: picked !== null,
    gcTime: 0,
    meta: { silentError: true },
  });
  const move = useMutation({
    mutationFn: (target: SearchResultType) => moveLogsFn(source, target),
    onSuccess: ({ movedCount }, target) => {
      invalidateMovedLogs(queryClient, target.type);
      toast.success(`Moved ${logCount(movedCount)}`);
      onClose();
      onMoved?.(target);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const plan = preview.data;
  const misfits = plan && picked && misfitText(plan, picked.type);
  const typeChange = plan && picked && typeChangeText(plan, picked.type);
  const canMove = Boolean(plan?.logs) && !misfits;
  return (
    <Modal
      open
      size="lg"
      title={title}
      dismissable={!move.isPending}
      onClose={onClose}
      actions={
        picked && (
          <>
            <Button appearance="ghost" disabled={move.isPending} onClick={() => setPicked(null)}>
              Choose another title
            </Button>
            {canMove && (
              <Button variant="primary" loading={move.isPending} onClick={() => move.mutate(picked)}>
                Move {logCount(plan!.logs)}
              </Button>
            )}
          </>
        )
      }
    >
      {/* The search stays mounted, so another choice starts from the same results. */}
      <div className={picked ? 'hidden' : undefined}>
        <TitleSearch
          query={query}
          initialType={type}
          withChannels
          emptyText="No titles found. Try another search."
          onPick={setPicked}
        />
      </div>
      {picked &&
        (preview.isError ? (
          <QueryError error={preview.error} onRetry={() => void preview.refetch()} retrying={preview.isFetching} />
        ) : !plan ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : !plan.logs ? (
          <p>These logs already have this title.</p>
        ) : (
          <div className="space-y-3">
            <ul className="space-y-2" aria-label="Old title">
              {plan.from.slice(0, SHOWN_TITLES).map((group) => (
                <TitleRow
                  key={`${group.type}:${group.mediaId}:${group.name}`}
                  type={group.type}
                  media={group.media}
                  name={group.name}
                  detail={logCount(group.logs)}
                />
              ))}
            </ul>
            {plan.from.length > SHOWN_TITLES && (
              <p className="text-sm text-base-content/70">and {plan.from.length - SHOWN_TITLES} more</p>
            )}
            <ArrowDown className="ml-3 h-5 w-5 text-base-content/70" aria-hidden="true" />
            <ul aria-label="New title">
              <TitleRow type={picked.type} media={picked} />
            </ul>
            {(misfits || typeChange) && (
              <p className={`flex gap-2 text-sm ${misfits ? 'text-error' : 'text-warning'}`} role="alert">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {misfits || typeChange}
              </p>
            )}
            {canMove && leftoverText(plan) && <p className="text-sm text-base-content/70">{leftoverText(plan)}</p>}
          </div>
        ))}
    </Modal>
  );
}
