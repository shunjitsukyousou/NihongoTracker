import { useQuery } from '@tanstack/react-query';
import { Flag, TrendingUp } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { getStoryFn } from '../api/trackerApi';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { Cover } from '../components/wrapped/TopMedia';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { useStatsLanguage } from '../store/statsLanguage';
import { useUserDataStore } from '../store/userData';
import type { OutletProfileContextType, StoryMoment, TitleCard } from '../types';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { storyYears } from '../utils/storyYears';
import { dayText } from '../utils/yearText';
import { plainMentions } from '../utils/noteMentions';

/** The big moments of the languages in order. */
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

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Your story</h1>
        <StatsLanguageSwitcher />
      </div>
      {story.isError ? (
        <QueryError error={story.error} onRetry={() => void story.refetch()} retrying={story.isFetching} />
      ) : !story.data ? (
        <PageLoader />
      ) : story.data.length === 0 ? (
        <p className="surface p-8 text-center text-base-content/70">Your story starts with your first log.</p>
      ) : (
        storyYears(story.data).map(({ year, moments }) => (
          <section key={year} aria-label={year}>
            <h2 className="mb-3 text-lg font-bold tabular-nums">{year}</h2>
            <ol className="ml-4 border-l-2 border-base-300">
              {moments.map((moment) => (
                <Moment key={keyOf(moment)} moment={moment} blurAdult={blurAdult} />
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}

const keyOf = (moment: StoryMoment) =>
  `${moment.kind}:${moment.day}:${moment.kind === 'firstFinished' ? moment.type : ''}`;

function Moment({ moment, blurAdult }: { moment: StoryMoment; blurAdult: boolean }) {
  const isLevel = moment.kind === 'level';
  const Icon = isLevel ? TrendingUp : moment.kind === 'firstLog' ? Flag : mediaTypeConfig(moment.type).icon;
  const media = isLevel ? null : moment.media;
  return (
    <li className="relative pb-4 pl-8">
      <span
        className={
          isLevel
            ? 'absolute top-0 -left-[calc(0.875rem+1px)] flex h-7 w-7 items-center justify-center rounded-full bg-base-300 text-base-content'
            : 'absolute top-0 -left-[calc(0.875rem+1px)] flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-content'
        }
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      {isLevel ? (
        <p className="flex min-h-7 items-center justify-between gap-3">
          <span className="font-medium">Level {moment.level}</span>
          <Day day={moment.day} />
        </p>
      ) : (
        <div className="surface flex items-start gap-3 p-3">
          {media && <Cover media={media} blurAdult={blurAdult} />}
          <div className="min-w-0 flex-1">
            <p className="text-sm text-base-content/70">
              {moment.kind === 'firstLog' ? 'First log' : `First ${mediaTypeConfig(moment.type).label} finished`}
            </p>
            {media ? (
              <TitleLink media={media} />
            ) : (
              <p className="font-semibold break-words">
                {(moment.kind === 'firstLog' && plainMentions(moment.description ?? '')) || mediaTypeConfig(moment.type).label}
              </p>
            )}
          </div>
          <Day day={moment.day} />
        </div>
      )}
    </li>
  );
}

function TitleLink({ media }: { media: TitleCard }) {
  return (
    <Link to={`/${media.type}/${media.mediaId}`} className="link link-hover font-semibold break-words" lang={titleLang(media)}>
      {getMediaDisplayTitle(media, media.mediaId)}
    </Link>
  );
}

function Day({ day }: { day: string }) {
  return (
    <time dateTime={day} className="shrink-0 text-sm text-base-content/70 tabular-nums">
      {dayText(day)}
    </time>
  );
}
