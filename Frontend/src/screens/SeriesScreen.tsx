import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleMinus, Plus, Undo2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { addToSeriesFn, getSeriesFn, removeFromSeriesFn, type TitleRef } from '../api/seriesApi';
import MediaCover from '../components/home/MediaCover';
import TitleSearch from '../components/programs/TitleSearch';
import { SpeedBars, StatsCard, StatsFacts } from '../components/stats/StatsParts';
import CompareLink from '../components/title/CompareLink';
import TitleStatsLink from '../components/title/TitleStatsLink';
import ActionMenu from '../components/ui/ActionMenu';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import Spinner, { PageLoader } from '../components/ui/Spinner';
import { MEDIA_STATUS_LABELS, MEDIA_TYPE_LABELS } from '../constants/labels';
import { getMediaTypeColor } from '../constants/mediaColors';
import { useDateFormatting } from '../hooks/useDateFormatting';
import type { ISeries, ISeriesCard, ISeriesTitle } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { PictureDetails } from '../contexts/pictureDetails';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { plural } from '../utils/plural';
import { amountTexts, namingTitle, timeByType } from '../utils/series';
import { hoursText } from '../utils/statsText';
import { numberWithCommas } from '../utils/utils';

const titlePath = ({ type, contentId }: TitleRef) => `/${type}/${encodeURIComponent(contentId)}`;

/** All titles of a series with the time of the owner. The address has one of its titles. */
export default function SeriesScreen() {
  const { mediaType = '', mediaId = '' } = useParams();
  const title: TitleRef = { type: mediaType, contentId: mediaId };
  const queryClient = useQueryClient();
  const [isAdding, setIsAdding] = useState(false);
  const queryKey = ['series', mediaType, mediaId];
  const query = useQuery({ queryKey, queryFn: () => getSeriesFn(title), meta: { silentError: true } });

  const change = useMutation({
    mutationFn: ({ other, isRemoved }: { other: TitleRef; isRemoved: boolean }) =>
      isRemoved ? removeFromSeriesFn(title, other) : addToSeriesFn(title, other),
    onSuccess: (series) => {
      // The other pages of this series change too.
      void queryClient.invalidateQueries({ queryKey: ['series'], refetchType: 'none' });
      queryClient.setQueryData(queryKey, series);
      setIsAdding(false);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const add = (other: TitleRef) => change.mutate({ other, isRemoved: false });

  if (!query.data)
    return (
      <PageContainer width="lg">
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : (
          <PageLoader />
        )}
      </PageContainer>
    );

  const series = query.data;
  const logged = series.titles.filter(({ total }) => total.logs > 0);
  const naming = namingTitle(series.titles, mediaId);
  return (
    <PageContainer width="lg" className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-base-content/70">Series</p>
          <h1 className="text-2xl font-bold break-words" lang={titleLang(naming)}>{getMediaDisplayTitle(naming)}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <TitleStatsLink titles={logged} />
          <CompareLink titles={logged} />
          <Button size="sm" appearance="outline" onClick={() => setIsAdding(true)}>
            <Plus className="h-4 w-4" />
            Add a title
          </Button>
        </div>
      </header>

      {series.isRemoved && (
        <div className="surface flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p>You removed this title from its series.</p>
          <Button size="sm" loading={change.isPending} onClick={() => add(title)}>Put it back</Button>
        </div>
      )}
      {series.isIncomplete && (
        <div className="surface flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p>AniList or VNDB did not answer, so titles can be missing.</p>
          <Button size="sm" loading={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>
        </div>
      )}

      <PictureDetails value={[getMediaDisplayTitle(naming)]}>
        <Totals series={series} />
        <SpeedByTitle titles={series.titles} />
      </PictureDetails>

      <StatsCard title={`${series.total.titles} ${plural(series.total.titles, 'title', 'titles')}`}>
        <ol className="divide-y divide-base-300" aria-label="Titles of the series">
          {series.titles.map((item) => (
            <TitleRow
              key={`${item.type}:${item.contentId}`}
              title={item}
              isCurrent={item.contentId === mediaId}
              onRemove={() => change.mutate({ other: item, isRemoved: true })}
            />
          ))}
        </ol>
        {series.hasMore && <p className="text-sm text-base-content/70">The series has more titles. This page shows only the closest ones.</p>}
      </StatsCard>

      {series.removed.length > 0 && (
        <StatsCard title="Removed titles">
          <ul className="space-y-3">
            {series.removed.map((item) => (
              <li key={`${item.type}:${item.contentId}`} className="flex items-center gap-3">
                <TitleName title={item} />
                <Button size="sm" appearance="ghost" disabled={change.isPending} onClick={() => add(item)}>
                  <Undo2 className="h-4 w-4" />
                  Put back
                </Button>
              </li>
            ))}
          </ul>
        </StatsCard>
      )}

      <Modal open={isAdding} onClose={() => setIsAdding(false)} title="Add a title to the series" size="lg">
        <div className="space-y-3">
          <p className="text-sm text-base-content/70">The other titles of its series come with it.</p>
          <TitleSearch query="" initialType="book" emptyText="No titles found. Try another search." disabled={change.isPending} onPick={add} />
          {change.isPending && <div className="flex justify-center"><Spinner /></div>}
        </div>
      </Modal>
    </PageContainer>
  );
}

function Totals({ series: { total, titles } }: { series: ISeries }) {
  const { formatDateOnly } = useDateFormatting();
  const facts = [
    { label: 'Time', value: hoursText(total.minutes) },
    { label: 'Finished', value: `${total.finished} of ${total.titles}` },
    ...(total.chars > 0 ? [{ label: 'Characters', value: numberWithCommas(total.chars) }] : []),
    ...(total.episodes > 0 ? [{ label: 'Episodes', value: numberWithCommas(total.episodes) }] : []),
    ...(total.pages > 0 ? [{ label: 'Pages', value: numberWithCommas(total.pages) }] : []),
    ...(total.firstLogDate && total.lastLogDate
      ? [
          { label: 'First log', value: formatDateOnly(total.firstLogDate) },
          { label: 'Last log', value: formatDateOnly(total.lastLogDate) },
        ]
      : []),
  ];
  const types = timeByType(titles).filter(({ minutes }) => minutes > 0);
  return (
    <div className={types.length > 1 ? 'grid gap-5 md:grid-cols-2' : 'grid gap-5'}>
      <StatsCard title="Total">
        <StatsFacts facts={facts} />
      </StatsCard>
      {types.length > 1 && (
        <StatsCard isChart title="Time by type">
          <ul className="space-y-3">
            {types.map(({ type, minutes }) => (
              <li key={type}>
                <p className="flex justify-between gap-3 text-sm">
                  <span className="font-medium">{MEDIA_TYPE_LABELS[type]}</span>
                  <span className="text-base-content/70 tabular-nums">{hoursText(minutes)}</span>
                </p>
                <div className="mt-1.5 h-2 rounded-full bg-base-300" aria-hidden="true">
                  <div
                    className="h-2 rounded-full"
                    style={{ width: `${(minutes / types[0].minutes) * 100}%`, backgroundColor: getMediaTypeColor(type) }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </StatsCard>
      )}
    </div>
  );
}

/** The speed of the first read of each title, in the order of the series. */
function SpeedByTitle({ titles }: { titles: ISeriesTitle[] }) {
  const read = titles.flatMap((title) => (title.firstReadSpeed === null ? [] : [{ title, speed: title.firstReadSpeed }]));
  if (read.length < 2) return null;
  return (
    <StatsCard isChart title="Speed of the first read">
      <SpeedBars
        rows={read.map(({ title, speed }) => ({
          id: `${title.type}:${title.contentId}`,
          label: getMediaDisplayTitle(title),
          lang: titleLang(title),
          speed,
        }))}
      />
    </StatsCard>
  );
}

function TitleName({ title, children }: { title: ISeriesCard; children?: React.ReactNode }) {
  return (
    <Link to={titlePath(title)} className="group flex min-w-0 flex-1 items-center gap-3">
      <MediaCover type={title.type} media={title} className="h-20 w-14" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-medium break-words group-hover:underline" lang={titleLang(title)}>
          {getMediaDisplayTitle(title)}
        </p>
        {children ?? <p className="text-sm text-base-content/70">{MEDIA_TYPE_LABELS[title.type]}</p>}
      </div>
    </Link>
  );
}

function TitleRow({ title, isCurrent, onRemove }: { title: ISeriesTitle; isCurrent: boolean; onRemove: () => void }) {
  const status = title.isCompleted ? 'completed' : title.mediaStatus;
  const amounts = amountTexts(title.total);
  return (
    <li className="flex items-center gap-2 py-3 first:pt-0 last:pb-0">
      <TitleName title={title}>
        <p className="text-sm text-base-content/70">
          {[MEDIA_TYPE_LABELS[title.type], title.released?.slice(0, 4)].filter(Boolean).join(', ')}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          {status && (
            <span className={status === 'completed' ? 'inline-flex items-center gap-1 text-success' : 'text-base-content/70'}>
              {status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              {MEDIA_STATUS_LABELS[status]}
            </span>
          )}
          <span className="tabular-nums">{amounts.length ? amounts.join(', ') : title.total.logs > 0 ? '' : 'No logs'}</span>
        </p>
      </TitleName>
      {!isCurrent && (
        <ActionMenu
          label={`Actions for ${getMediaDisplayTitle(title)}`}
          actions={[{ label: 'Remove from the series', icon: CircleMinus, onSelect: onRemove }]}
        />
      )}
    </li>
  );
}
