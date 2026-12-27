import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, CircleMinus, RefreshCw, Stethoscope } from 'lucide-react';
import { toast } from 'react-toastify';
import ProblemReport from '../components/ProblemReport';
import PageContainer from '../components/ui/PageContainer';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import { buttonClass } from '../components/ui/buttons';
import { checkSourcesFn, getKeptCoversFn, getReleaseWatchFn, getWeeklyBackupFn, retryWeeklyBackupFn } from '../api/checkUpApi';
import { getAnkiOverviewFn, getKnownWordsFn } from '../api/ankiApi';
import { getSyncStatusFn, runSyncFn } from '../api/syncApi';
import { usePhoneAccess } from '../hooks/usePhoneAccess';
import { getApiErrorMessage } from '../utils/apiError';
import {
  checkAnki,
  checkBackup,
  checkBackupCopy,
  checkCovers,
  checkKnownWords,
  checkPhone,
  checkReleases,
  checkSource,
  checkSync,
  type Check,
  type CheckState,
} from '../utils/checkUp';
import { plural } from '../utils/plural';
import { formatDateInTimezone, formatRelativeDateInTimezone } from '../utils/timezone';

/** The titles that each source gives. */
const SOURCE_TITLES: Record<string, string> = {
  AniList: 'Anime, manga, and light novels',
  VNDB: 'Visual novels',
  Jiten: 'Difficulty, lengths, and Japanese titles',
  TVmaze: 'TV shows',
  MangaUpdates: 'New volumes of manga and light novels',
  'Open Library': 'Books',
  'Google Books': 'Books',
  IGDB: 'Games',
  YouTube: 'Videos and channels',
};

const STATES: Record<CheckState, { icon: typeof CircleCheck; label: string; className: string }> = {
  ok: { icon: CircleCheck, label: 'Works', className: 'text-success' },
  problem: { icon: CircleAlert, label: 'Problem', className: 'text-error' },
  off: { icon: CircleMinus, label: 'Off', className: 'text-base-content/70' },
};

const dayText = (day: string) =>
  formatDateInTimezone(`${day}T00:00:00Z`, 'UTC', { year: 'numeric', month: 'short', day: 'numeric' });
const agoText = (date: string) => formatRelativeDateInTimezone(date).toLowerCase();

/** The result of a query. A server that does not answer is a problem of the part too. */
function resultOf<T>({ data, error }: UseQueryResult<T>, check: (data: NonNullable<T>) => Check): Check | null {
  if (error) return { state: 'problem', text: getApiErrorMessage(error) };
  return data ? check(data) : null;
}

function CheckRow({ name, detail, check, children }: { name: string; detail?: string; check: Check | null; children?: ReactNode }) {
  const state = check && STATES[check.state];
  const Icon = state?.icon;
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        {Icon ? <Icon className={`h-5 w-5 ${state.className}`} aria-hidden="true" /> : <Spinner size="sm" />}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-medium">
          {name}
          {state && <span className={`ml-2 text-xs font-normal ${state.className}`}>{state.label}</span>}
        </p>
        {detail && <p className="text-xs text-base-content/70">{detail}</p>}
        {check && <p className="text-sm break-words text-base-content/80">{check.text}</p>}
        {check?.help && <p className="mt-1 text-sm break-words text-base-content/70">{check.help}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </li>
  );
}

const linkClass = buttonClass({ appearance: 'ghost', size: 'sm' });

/** Shows if the parts that work in the background are fine, and what to do when one is not. */
export default function CheckUpScreen() {
  const queryClient = useQueryClient();
  // The browser of a phone gets null, and then the page has only what the phone can use.
  const phone = usePhoneAccess();
  const isComputer = Boolean(phone.data);
  const backup = useQuery({ queryKey: ['weeklyBackup'], queryFn: getWeeklyBackupFn, enabled: isComputer });
  const sync = useQuery({ queryKey: ['syncStatus'], queryFn: getSyncStatusFn, enabled: isComputer });
  const covers = useQuery({ queryKey: ['keptCovers'], queryFn: getKeptCoversFn, enabled: isComputer });
  const releases = useQuery({ queryKey: ['releaseWatch'], queryFn: getReleaseWatchFn, enabled: isComputer });
  const anki = useQuery({ queryKey: ['anki'], queryFn: getAnkiOverviewFn });
  const words = useQuery({ queryKey: ['knownWords'], queryFn: getKnownWordsFn });
  const sources = useQuery({
    queryKey: ['sourceCheck'],
    queryFn: checkSourcesFn,
    // Each check sends a request to each source, so only a new visit or the button repeats it.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const onError = (error: unknown) => toast.error(getApiErrorMessage(error));
  const retryBackup = useMutation({
    mutationFn: retryWeeklyBackupFn,
    onSuccess: (status) => {
      queryClient.setQueryData(['weeklyBackup'], status);
      void queryClient.invalidateQueries({ queryKey: ['savedBackups'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError,
  });
  // A sync can bring data of the other computers, so all screens read again.
  const syncNow = useMutation({ mutationFn: runSyncFn, onSettled: () => queryClient.invalidateQueries(), onError });

  const checks = {
    backup: isComputer ? resultOf(backup, (status) => checkBackup(status, dayText)) : undefined,
    copy: isComputer ? resultOf(backup, (status) => checkBackupCopy(status.copy, dayText)) : undefined,
    sync: isComputer ? resultOf(sync, (status) => checkSync(status, agoText)) : undefined,
    phone: phone.data ? checkPhone(phone.data) : undefined,
    covers: isComputer ? resultOf(covers, checkCovers) : undefined,
    releases: isComputer ? resultOf(releases, (watch) => checkReleases(watch, agoText)) : undefined,
    anki: resultOf(anki, checkAnki),
    words: resultOf(words, (report) => checkKnownWords(report, agoText)),
  };
  const sourceChecks = (sources.data ?? []).map((source) => ({ ...source, check: checkSource(source) }));
  const all = [...Object.values(checks), ...sourceChecks.map(({ check }) => check)];
  const isChecking = phone.isPending || sources.isFetching || all.includes(null);
  const problems =
    all.filter((check) => check?.state === 'problem').length + (sources.isError ? 1 : 0) + (phone.isError ? 1 : 0);
  const summary = problems
    ? `${problems} ${plural(problems, 'problem', 'problems')} found`
    : isChecking
      ? 'Checking...'
      : 'Everything works';

  return (
    <PageContainer width="md" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <Stethoscope className="size-7 text-primary" />
            App check-up
          </h1>
          <p className="mt-1 text-base-content/80" role="status">
            {summary}
          </p>
        </div>
        <ProblemReport />
      </div>

      <section className="card surface">
        <div className="card-body">
          <h2 className="card-title text-base">This app</h2>
          <ul className="divide-y divide-base-300">
            {phone.isError && <CheckRow name="Server" check={{ state: 'problem', text: getApiErrorMessage(phone.error) }} />}
            {checks.backup !== undefined && (
              <CheckRow name="Weekly backup" check={checks.backup}>
                {checks.backup?.state === 'problem' && (
                  <Button size="sm" variant="primary" loading={retryBackup.isPending} onClick={() => retryBackup.mutate()}>
                    Try again
                  </Button>
                )}
                <Link to="/settings?tab=advanced" className={linkClass}>
                  Backups
                </Link>
              </CheckRow>
            )}
            {checks.copy !== undefined && (
              <CheckRow name="Copy of the backup" check={checks.copy}>
                {checks.copy?.state === 'problem' && (
                  <Button size="sm" variant="primary" loading={retryBackup.isPending} onClick={() => retryBackup.mutate()}>
                    Try again
                  </Button>
                )}
                <Link to="/settings?tab=advanced" className={linkClass}>
                  Folder
                </Link>
              </CheckRow>
            )}
            {checks.sync !== undefined && (
              <CheckRow name="Sync between computers" check={checks.sync}>
                {sync.data?.connected && (
                  <Button
                    size="sm"
                    variant={checks.sync?.state === 'problem' ? 'primary' : 'default'}
                    loading={syncNow.isPending}
                    onClick={() => syncNow.mutate()}
                  >
                    Sync now
                  </Button>
                )}
                <Link to="/settings?tab=advanced" className={linkClass}>
                  Settings
                </Link>
              </CheckRow>
            )}
            {checks.phone && (
              <CheckRow name="Phone connection" check={checks.phone}>
                <Link to="/settings?tab=advanced" className={linkClass}>
                  Settings
                </Link>
              </CheckRow>
            )}
            {checks.covers !== undefined && <CheckRow name="Covers without internet" check={checks.covers} />}
            {checks.releases !== undefined && <CheckRow name="New releases of finished titles" check={checks.releases} />}
            <CheckRow name="Anki" check={checks.anki}>
              <Link to="/anki" className={linkClass}>
                Anki
              </Link>
            </CheckRow>
            <CheckRow name="Known words" check={checks.words} />
          </ul>
        </div>
      </section>

      <section className="card surface">
        <div className="card-body">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title text-base">Sources of titles</h2>
            <Button size="sm" loading={sources.isFetching} onClick={() => void sources.refetch()}>
              {!sources.isFetching && <RefreshCw className="size-4" aria-hidden="true" />}
              Check again
            </Button>
          </div>
          {sources.isError ? (
            <p role="alert" className="text-sm text-error">
              {getApiErrorMessage(sources.error)}
            </p>
          ) : (
            <ul className="divide-y divide-base-300">
              {sources.isPending
                ? Object.entries(SOURCE_TITLES).map(([name, detail]) => (
                    <CheckRow key={name} name={name} detail={detail} check={null} />
                  ))
                : sourceChecks.map(({ name, check }) => (
                    <CheckRow key={name} name={name} detail={SOURCE_TITLES[name]} check={check} />
                  ))}
            </ul>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
