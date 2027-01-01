import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Clock, Flag, Flame, Pencil, PenLine, Plus, Trash2, TrendingUp, Trophy, type LucideIcon } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import { deleteStoryMomentFn } from '../api/storyApi';
import { getStoryFn } from '../api/trackerApi';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import StoryMomentModal from '../components/story/StoryMomentModal';
import ActionMenu from '../components/ui/ActionMenu';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { Cover } from '../components/wrapped/TopMedia';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { useStatsLanguage } from '../store/statsLanguage';
import { useUserDataStore } from '../store/userData';
import type { OutletProfileContextType, OwnMoment, StoryMoment, TitleCard } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { getMediaDisplayTitle, textLang, titleLang } from '../utils/mediaTitle';
import { momentText } from '../utils/storyText';
import { storyYears } from '../utils/storyYears';
import { dayText } from '../utils/yearText';
import { plainMentions } from '../utils/noteMentions';

const TOTAL_ICONS = { hours: Clock, chars: BookOpen, finished: Trophy, title: Clock, streak: Flame };

/** The big moments of the languages in order, with the ones that the owner wrote. */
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

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Your story</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatsLanguageSwitcher />
          <Button size="sm" onClick={() => setEditing(null)}>
            <Plus className="h-4 w-4" />
            Add a moment
          </Button>
        </div>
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
                <Moment
                  key={keyOf(moment)}
                  moment={moment}
                  blurAdult={blurAdult}
                  onEdit={setEditing}
                  onRemove={(own) => void confirmRemove(own)}
                />
              ))}
            </ol>
          </section>
        ))
      )}
      {editing !== undefined && <StoryMomentModal moment={editing ?? undefined} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

/** One day can have two moments of a kind, such as the hours in two titles. */
function keyOf(moment: StoryMoment): string {
  if (moment.kind === 'own') return moment.id;
  const title = 'media' in moment ? moment.media?.mediaId : '';
  return `${moment.day}:${title}:${momentText(moment)}`;
}

function iconOf(moment: StoryMoment): LucideIcon {
  if (moment.kind === 'own') return PenLine;
  if (moment.kind === 'firstLog') return Flag;
  if (moment.kind === 'firstFinished') return mediaTypeConfig(moment.type).icon;
  if (moment.kind === 'level') return TrendingUp;
  return TOTAL_ICONS[moment.total];
}

interface MomentProps {
  moment: StoryMoment;
  blurAdult: boolean;
  onEdit: (moment: OwnMoment) => void;
  onRemove: (moment: OwnMoment) => void;
}

function Moment({ moment, blurAdult, onEdit, onRemove }: MomentProps) {
  const Icon = iconOf(moment);
  const media = 'media' in moment ? moment.media : null;
  // A moment with only a few words has one line without a card.
  const isLine = moment.kind === 'level' || (moment.kind === 'total' && !media);
  return (
    <li className="relative pb-4 pl-8">
      <span
        className={
          isLine
            ? 'absolute top-0 -left-[calc(0.875rem+1px)] flex h-7 w-7 items-center justify-center rounded-full bg-base-300 text-base-content'
            : 'absolute top-0 -left-[calc(0.875rem+1px)] flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-content'
        }
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      {isLine ? (
        <p className="flex min-h-7 items-center justify-between gap-3">
          <span className="font-medium">{momentText(moment)}</span>
          <Day day={moment.day} />
        </p>
      ) : (
        <div className="surface flex items-start gap-3 p-3">
          {media && <Cover media={media} blurAdult={blurAdult} />}
          <div className="min-w-0 flex-1">
            {moment.kind === 'own' ? (
              <p className="font-semibold wrap-anywhere whitespace-pre-line" lang={textLang(moment.text, moment.language)}>
                {moment.text}
              </p>
            ) : (
              <p className="text-sm text-base-content/70">{momentText(moment)}</p>
            )}
            {media && <TitleLink media={media} isSmall={moment.kind === 'own'} />}
            {moment.kind === 'firstLog' && !media && (
              <p className="font-semibold break-words">
                {plainMentions(moment.description ?? '') || mediaTypeConfig(moment.type).label}
              </p>
            )}
          </div>
          <Day day={moment.day} />
          {moment.kind === 'own' && (
            <ActionMenu
              label="Actions for this moment"
              actions={[
                { label: 'Edit', icon: Pencil, onSelect: () => onEdit(moment) },
                { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => onRemove(moment) },
              ]}
            />
          )}
        </div>
      )}
    </li>
  );
}

function TitleLink({ media, isSmall }: { media: TitleCard; isSmall: boolean }) {
  return (
    <Link
      to={`/${media.type}/${media.mediaId}`}
      className={isSmall ? 'link link-hover text-sm text-base-content/70 break-words' : 'link link-hover font-semibold break-words'}
      lang={titleLang(media)}
    >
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
