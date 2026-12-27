import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { confetti } from '@tsparticles/confetti';
import { CheckCircle2 } from 'lucide-react';
import { getUpNextFn, UP_NEXT_KEY } from '../../api/upNextApi';
import { getMediaFn, getUserLogsFn } from '../../api/trackerApi';
import { useStartTitle } from '../../hooks/useStartTitle';
import { useTimezone } from '../../hooks/useTimezone';
import type { FinishedTitle } from '../../store/finishCard';
import { useUserDataStore } from '../../store/userData';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { currentPassLogs, passName } from '../../utils/repeats';
import { numberRows, titleNumbers } from '../../utils/titleNumbers';
import MediaCover from '../home/MediaCover';
import NextTitleRow from './NextTitleRow';
import { StatsFacts } from '../stats/StatsParts';
import Button from '../ui/Button';

/** The cover of a title that the owner finished, with the numbers of this read. */
export default function FinishCard({ title: { type, contentId }, onClose }: { title: FinishedTitle; onClose: () => void }) {
  const { timezone, dayStartHour } = useTimezone();
  const username = useUserDataStore((state) => state.user?.username);
  const { data, isError } = useQuery({
    queryKey: ['finishCard', type, contentId],
    queryFn: async () => {
      const [media, logs] = await Promise.all([
        getMediaFn(contentId, type, username),
        getUserLogsFn(username!, { mediaId: contentId, type, limit: 0, page: 1 }),
      ]);
      return { media, logs: currentPassLogs(logs, media.pass) };
    },
    enabled: Boolean(username),
    // The numbers must have the log that finished the title.
    staleTime: 0,
    gcTime: 0,
    meta: { silentError: true },
  });
  const upNext = useQuery({ queryKey: UP_NEXT_KEY, queryFn: getUpNextFn, staleTime: 0, meta: { silentError: true } });
  const start = useStartTitle(onClose);
  const next = upNext.data?.titles.find((planned) => planned.contentId !== contentId || planned.type !== type);
  // Without a log there is nothing to show, for example for a title from before the app.
  const isEmpty = isError || data?.logs.length === 0;
  const isReady = Boolean(data) && !isEmpty;

  useEffect(() => {
    if (isEmpty) onClose();
  }, [isEmpty, onClose]);
  useEffect(() => {
    if (isReady) void confetti({ disableForReducedMotion: true, particleCount: 60, spread: 80, origin: { y: 0.4 }, zIndex: 10000 });
  }, [isReady]);

  if (!data || isEmpty) return null;
  const { media, logs } = data;
  const rows = numberRows([titleNumbers(logs, { timezone, dayStartHour, weekStartsOn: 1 })]);
  const { pass = 1 } = media;
  return (
    // This is not a native dialog, because the Undo button of a new log must stay on top of it.
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div role="dialog" aria-label="Finished" className="surface-raised m-auto w-full max-w-xl space-y-5 p-5 sm:p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <MediaCover type={type} media={media} className="h-54 w-36" />
          <div className="w-full min-w-0 space-y-4">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {pass > 1 ? `Finished, ${passName(type, pass).toLowerCase()}` : 'Finished'}
              </p>
              <p className="text-xl font-bold break-words" lang={titleLang(media)}>{getMediaDisplayTitle(media)}</p>
            </div>
            <StatsFacts facts={rows.map(({ label, values: [value] }) => ({ label, value }))} />
          </div>
        </div>
        {next && (
          <div className="surface-muted p-3">
            <NextTitleRow media={next} note="Up next">
              <Button size="sm" loading={start.isPending} onClick={() => start.mutate(next)}>Start</Button>
            </NextTitleRow>
          </div>
        )}
        <Button variant="primary" block autoFocus onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}
