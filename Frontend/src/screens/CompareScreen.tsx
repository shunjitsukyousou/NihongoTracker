import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMediaFn, getUserLogsFn } from '../api/trackerApi';
import MediaCover from '../components/home/MediaCover';
import { SpeedBars, StatsCard } from '../components/stats/StatsParts';
import ChooseTitles from '../components/title/ChooseTitles';
import NumbersTable, { NumbersRow } from '../components/title/NumbersTable';
import Button from '../components/ui/Button';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { jitenLevel } from '../constants/jitenLevels';
import { useTimezone } from '../hooks/useTimezone';
import { useAddressFilters } from '../stem/useAddressFilters';
import { useUserDataStore } from '../store/userData';
import type { IMediaDocument } from '../types';
import { logLanguage } from '../utils/immersionLanguages';
import { getLogTypeLabel } from '../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { plural } from '../utils/plural';
import { logsByPass, passName, withTrack } from '../utils/repeats';
import { readTitleKeys, splitTitleKey, titleKeyPath } from '../utils/titleKeys';
import { passNumbers, titleNumbers } from '../utils/titleNumbers';

/** Such as "3.4, Hard". Only Japanese titles have a difficulty. */
function difficultyText({ jiten, jitenDifficulty }: Awaited<ReturnType<typeof getMediaFn>>): string {
  const level = jitenLevel(jiten?.mainDeck.difficulty);
  return [jitenDifficulty?.toFixed(1), level?.name].filter(Boolean).join(', ') || '-';
}

/** Any number of titles beside each other. Only the latest read of each one counts. */
export default function CompareScreen() {
  const { params, set } = useAddressFilters();
  const keys = readTitleKeys(params.get('titles'));
  const setKeys = (next: string[]) => set('titles', next.join(',') || null);
  const [isChoosing, setIsChoosing] = useState(false);
  const { timezone, dayStartHour } = useTimezone();
  const username = useUserDataStore((state) => state.user?.username);
  const queries = useQueries({
    queries: keys.map((key) => {
      const { type, contentId } = splitTitleKey(key);
      return {
        queryKey: ['compareTitles', key, username],
        queryFn: async () => {
          const [media, logs] = await Promise.all([
            getMediaFn(contentId, type, username),
            getUserLogsFn(username!, { mediaId: contentId, type: type as IMediaDocument['type'], limit: 0, page: 1 }),
          ]);
          return { key, media, logs };
        },
        enabled: Boolean(username),
        // A log can be new since the last visit.
        staleTime: 0,
        meta: { silentError: true },
      };
    }),
  });

  const rule = { timezone, dayStartHour, weekStartsOn: 1 as const };
  const columns = queries.flatMap(({ data }) => {
    if (!data) return [];
    // A reread that has no log yet leaves the read before it as the latest one.
    // Each language has a latest read, and the one with the newest log counts.
    const passes = passNumbers(data.logs, rule);
    const last = passes.filter(({ language }, index) => language !== passes[index + 1]?.language || index === passes.length - 1);
    const latest = last.sort((a, b) => (a.lastDay ?? '').localeCompare(b.lastDay ?? '')).pop();
    const { pass = 1, language } = latest ?? {};
    const track = withTrack(data.media, language);
    return [{
      ...data,
      pass,
      language,
      isOpen: !track.isCompleted && pass === (track.pass ?? 1),
      numbers: latest ?? titleNumbers([], rule),
      languages: logsByPass(data.logs).filter((one) => one.pass === pass && one.language === language).flatMap(({ logs }) => logs.map(logLanguage)),
    }];
  });
  const failed = queries.filter(({ isError, data }) => isError && !data);
  const isLoading = queries.some(({ isPending }) => isPending);
  const speeds = columns.filter(({ numbers }) => numbers.speed !== null);
  const hasLanguages = new Set(speeds.flatMap(({ languages }) => languages)).size > 1;

  return (
    <PageContainer width="xl" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Compare titles</h1>
        <Button size="sm" variant={keys.length > 1 ? 'default' : 'primary'} appearance={keys.length > 1 ? 'outline' : 'solid'} onClick={() => setIsChoosing(true)}>
          <Plus className="h-4 w-4" />
          Choose titles
        </Button>
      </header>

      {!keys.length && <p className="surface p-6 text-center text-base-content/70">Choose the titles that you want to see beside each other.</p>}
      {failed.length > 0 && (
        <QueryError
          error={failed[0].error}
          onRetry={() => failed.forEach((query) => void query.refetch())}
          retrying={failed.some(({ isFetching }) => isFetching)}
        />
      )}
      {isLoading && !columns.length && <PageLoader />}

      {columns.length > 0 && (
        <section className="surface p-4 sm:p-5" aria-label="Numbers">
          <NumbersTable
            label="Numbers of the titles"
            columns={columns.map(({ key, media, pass, language, isOpen, numbers }) => ({
              id: key,
              numbers,
              head: (
                <div className="w-28 space-y-1 sm:w-36">
                  <div className="flex items-start justify-between">
                    <MediaCover type={media.type} media={media} className="h-28 w-20" />
                    <Button
                      appearance="ghost"
                      size="xs"
                      shape="circle"
                      aria-label={`Take out ${getMediaDisplayTitle(media)}`}
                      onClick={() => setKeys(keys.filter((other) => other !== key))}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <Link to={titleKeyPath(key)} className="line-clamp-3 text-sm break-words hover:underline" lang={titleLang(media)}>
                    {getMediaDisplayTitle(media)}
                  </Link>
                  <p className="text-xs font-normal text-base-content/70">
                    {[getLogTypeLabel(media.type), (pass > 1 || language) && passName(media.type, pass, language), isOpen && 'Not finished'].filter(Boolean).join(', ')}
                  </p>
                </div>
              ),
            }))}
          >
            <NumbersRow name="Difficulty" values={columns.map(({ key, media }) => ({ id: key, value: difficultyText(media) }))} />
          </NumbersTable>
        </section>
      )}

      {speeds.length > 1 && (
        <StatsCard isChart title="Characters per hour">
          <SpeedBars
            rows={speeds.map(({ key, media, numbers }) => ({
              id: key,
              label: getMediaDisplayTitle(media),
              lang: titleLang(media),
              speed: numbers.speed!,
            }))}
          />
          {hasLanguages && (
            <p className="text-xs text-base-content/70">
              The same text has a different number of characters in each language, so these speeds do not compare well.
            </p>
          )}
        </StatsCard>
      )}

      {isChoosing && (
        <ChooseTitles
          chosen={keys}
          saveText={(count) => (count ? `Compare ${count} ${plural(count, 'title', 'titles')}` : 'Compare')}
          onClose={() => setIsChoosing(false)}
          onSave={(next) => {
            setKeys(next);
            setIsChoosing(false);
          }}
        />
      )}
    </PageContainer>
  );
}
