import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import { deleteStoryMomentFn } from '../api/storyApi';
import { getStoryFn } from '../api/trackerApi';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import Moment from '../components/story/Moment';
import StoryMomentModal from '../components/story/StoryMomentModal';
import YearHead from '../components/story/YearHead';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { useStatsLanguage } from '../store/statsLanguage';
import { useUserDataStore } from '../store/userData';
import type { OutletProfileContextType, OwnMoment } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { parseDateValue } from '../utils/dateInput';
import { dayText } from '../utils/period';
import { storyChapters, type ListedMoment } from '../utils/storyChapters';
import { momentText } from '../utils/storyText';

/** The big moments of the languages, with one chapter for each year from the oldest. */
export default function StoryScreen() {
  const { username } = useOutletContext<OutletProfileContextType>();
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? false);
  const language = useStatsLanguage();
  const story = useQuery({
    // A change of ['user'] also loads the story again.
    queryKey: ['user', username, 'story', language],
    queryFn: () => getStoryFn(username, language),
    enabled: Boolean(username),
  });
  const queryClient = useQueryClient();
  /** Null adds a moment, and undefined shows no form. */
  const [editing, setEditing] = useState<OwnMoment | null>();
  const remove = useMutation({
    mutationFn: deleteStoryMomentFn,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['user'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmRemove = async (moment: OwnMoment) => {
    if (await confirmDialog('Delete this moment?', { destructive: true, confirmLabel: 'Delete' })) remove.mutate(moment.id);
  };

  const chapters = useMemo(() => storyChapters(story.data ?? { moments: [], years: [] }), [story.data]);
  // All years share one scale, so their months can be compared.
  const longestMonth = Math.max(0, ...chapters.flatMap(({ months }) => months));
  const start = story.data?.moments.find(({ kind }) => kind === 'firstLog');

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your story</h1>
          {start && <p className="mt-1 text-sm text-base-content/70">Since {dayText(start.day)}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatsLanguageSwitcher />
          <Button size="sm" variant="primary" onClick={() => setEditing(null)}>
            <Plus className="h-4 w-4" />
            Add a moment
          </Button>
        </div>
      </div>
      {story.isError ? (
        <div className="mt-8">
          <QueryError error={story.error} onRetry={() => void story.refetch()} retrying={story.isFetching} />
        </div>
      ) : !story.data ? (
        <PageLoader />
      ) : chapters.length === 0 ? (
        <p className="surface mt-8 p-8 text-center text-base-content/70">Your story starts with your first log.</p>
      ) : (
        <div className="mt-10 space-y-20">
          {chapters.map((chapter) => (
            <section key={chapter.year} aria-label={String(chapter.year)}>
              <YearHead chapter={chapter} longestMonth={longestMonth} />
              {chapter.groups.length > 0 && (
                <div className="mt-11 space-y-11">
                  {chapter.groups.map(({ month, moments }) => (
                    <div key={month} className="flex flex-col gap-x-6 gap-y-3 md:flex-row">
                      <h3 className="shrink-0 text-lg font-semibold text-base-content/70 md:w-28">{monthName(month)}</h3>
                      <ol aria-label={`Moments of ${monthName(month)}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-10 gap-y-7">
                        {moments.map((moment) => (
                          <Moment
                            key={keyOf(moment)}
                            moment={moment}
                            blurAdult={blurAdult}
                            onEdit={setEditing}
                            onRemove={(own) => void confirmRemove(own)}
                          />
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {editing !== undefined && <StoryMomentModal moment={editing ?? undefined} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

const monthName = (month: string) => parseDateValue(`${month}-01`)!.toLocaleDateString('en', { month: 'long' });

/** One day can have two moments of a kind, such as the hours in two titles. */
function keyOf(moment: ListedMoment): string {
  if (moment.kind === 'own') return moment.id;
  const title = 'media' in moment ? moment.media?.mediaId : '';
  return `${moment.day}:${title}:${momentText(moment)}`;
}
