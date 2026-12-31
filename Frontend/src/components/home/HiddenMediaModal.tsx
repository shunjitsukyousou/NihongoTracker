import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Play, Settings2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { getHiddenRecentMediaFn, hideRecentMediaFn } from '../../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { hasAdultCover } from '../../utils/adultCover';
import { getApiErrorMessage } from '../../utils/apiError';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import Field from '../ui/Field';
import Modal from '../ui/Modal';
import { MAX_CARDS } from './cardLimit';

type HiddenMediaModalProps = {
  open: boolean;
  onClose: () => void;
  limit: number;
  onLimitChange: (limit: number) => void;
  onUnhidden?: () => void;
};

/** The number of cards in Continue, and the titles that the user hid from it. */
export default function HiddenMediaModal({
  open,
  onClose,
  limit,
  onLimitChange,
  onUnhidden,
}: HiddenMediaModalProps) {
  const queryClient = useQueryClient();

  const { data: hiddenMedia = [], isLoading } = useQuery({
    queryKey: ['hiddenRecentMedia'],
    queryFn: getHiddenRecentMediaFn,
    enabled: open,
    staleTime: 1000 * 60,
  });

  const unhideMutation = useMutation({
    mutationFn: (mediaId: string) => hideRecentMediaFn('remove', mediaId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hiddenRecentMedia'] });
      onUnhidden?.();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manage Continue"
    >
      <Field
        label="Cards"
        aside={`${limit} ${plural(limit, 'card', 'cards')}`}
        className="mb-4"
      >
        {(id) => (
          <input
            id={id}
            type="range"
            min={1}
            max={MAX_CARDS}
            step={1}
            className="range range-primary w-full"
            value={limit}
            aria-valuetext={`${limit} ${plural(limit, 'card', 'cards')}`}
            onChange={(event) =>
              onLimitChange(Number(event.target.value))
            }
          />
        )}
      </Field>
      <h4 className="mb-2 text-sm font-medium">Hidden titles</h4>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="skeleton h-16 w-full rounded-box" />
          ))}
        </div>
      ) : hiddenMedia.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
          <Settings2 className="w-8 h-8 text-base-content/70" />
          <p className="text-sm text-base-content/70">
            Nothing hidden yet.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {hiddenMedia.map((media) => {
            const title = getMediaDisplayTitle(media, media.contentId);
            const image = media.contentImage || media.coverImage;
            const isAdult = hasAdultCover(media);
            const isPending = unhideMutation.isPending
              ? unhideMutation.variables === media.contentId
              : false;
            return (
              <div
                key={media.contentId}
                className="flex items-center gap-3 p-2 rounded-box bg-base-200/60 border border-base-300"
              >
                {image ? (
                  <img
                    src={image}
                    alt={title}
                    className={`w-12 h-16 rounded-field object-cover shrink-0 ${
                      isAdult ? 'blur-sm scale-110' : ''
                    }`}
                  />
                ) : (
                  <div className="w-12 h-16 rounded-field bg-base-300 flex items-center justify-center shrink-0">
                    <Play className="w-5 h-5 text-base-content/70" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate" lang={titleLang(media)}>{title}</p>
                  <p className="text-xs text-base-content/70">
                    {MEDIA_TYPE_LABELS[media.type]}
                  </p>
                </div>
                <Button
                  appearance="outline"
                  size="sm"
                  loading={isPending}
                  disabled={unhideMutation.isPending && !isPending}
                  onClick={() => unhideMutation.mutate(media.contentId)}
                  className="shrink-0"
                >
                  <Eye className="w-4 h-4" />
                  Unhide
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
