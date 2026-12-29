import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { keepTitleFn, updateMediaCompletionStatusFn } from '../../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { COLD_WEEKS, mediaSelectionKey } from '../../utils/immersionList';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import { BTN } from '../ui/buttons';
import Modal from '../ui/Modal';

const CHOICES = [
  { action: 'keep', label: 'Continue' },
  { action: 'paused', label: 'Pause' },
  { action: 'dropped', label: 'Drop' },
] as const;

type Choice = { media: IMediaDocument; action: (typeof CHOICES)[number]['action'] };

/** The titles in progress that the owner did not log for some weeks. */
export default function ColdTitlesModal({ open, onClose, titles }: { open: boolean; onClose: () => void; titles: IMediaDocument[] }) {
  const { formatRelativeDate } = useDateFormatting();
  const queryClient = useQueryClient();
  const choose = useMutation({
    mutationFn: ({ media: { type, contentId }, action }: Choice) =>
      action === 'keep' ? keepTitleFn(type, contentId) : updateMediaCompletionStatusFn({ type, mediaId: contentId, status: action }),
    onSuccess: () => {
      for (const key of ['recentLogs', 'media', 'currentMedia']) void queryClient.invalidateQueries({ queryKey: [key] });
      // The next press waits for the new list, so it never hits a row that moves.
      return queryClient.invalidateQueries({ queryKey: ['ImmersionList'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  return (
    <Modal open={open} onClose={onClose} title="Titles going cold">
      <p className="mb-3 text-sm text-base-content/70">
        {`In progress, without a log for ${COLD_WEEKS} weeks. "Continue" hides a title for ${COLD_WEEKS} weeks.`}
      </p>
      {titles.length === 0 ? (
        <p className="py-6 text-center text-base-content/70">Nothing is going cold.</p>
      ) : (
        <ul className="divide-y divide-base-300">
          {titles.map((media) => {
            const title = getMediaDisplayTitle(media);
            return (
              <li key={mediaSelectionKey(media)} className="flex gap-3 py-3" aria-label={title}>
                <MediaCover type={media.type} media={media} className="h-20 w-14" />
                <div className="min-w-0 flex-1 space-y-1">
                  <Link
                    to={`/${encodeURIComponent(media.type)}/${encodeURIComponent(media.contentId)}`}
                    className="link-hover line-clamp-2 font-medium"
                    lang={titleLang(media)}
                  >
                    {title}
                  </Link>
                  <p className="text-sm text-base-content/70">
                    {MEDIA_TYPE_LABELS[media.type]}
                    {media.lastLogDate ? `, last log ${formatRelativeDate(media.lastLogDate)}` : media.logCount ? '' : ', no logs'}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {CHOICES.map(({ action, label }) => (
                      <button
                        key={action}
                        type="button"
                        className={BTN.action}
                        aria-label={`${label} ${title}`}
                        disabled={choose.isPending}
                        onClick={() => choose.mutate({ media, action })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
