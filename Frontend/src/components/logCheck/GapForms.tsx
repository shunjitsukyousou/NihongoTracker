import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { getLogCheckFn, type GapLog } from '../../api/logCheckApi';
import { updateLogFn } from '../../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { minutesText } from '../../stem/labels';
import type { IUpdateLogRequest } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { languageName, logLanguage } from '../../utils/immersionLanguages';
import { invalidateChangedLogs } from '../../utils/logQueryInvalidation';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { askAboutOddLog } from '../../utils/oddLog';
import { plural } from '../../utils/plural';
import { validateUpdateLogData } from '../../utils/validation';
import MediaCover from '../home/MediaCover';
import Button from '../ui/Button';
import Field from '../ui/Field';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';

const INPUTS = [
  { name: 'hours', label: 'Hours', field: 'time' },
  { name: 'minutes', label: 'Minutes', field: 'time' },
  { name: 'chars', label: 'Characters', field: 'chars' },
  { name: 'pages', label: 'Pages', field: 'pages' },
] as const;

const amountText = (count: number | undefined, one: string, many: string) =>
  count ? `${numberText(count)} ${plural(count, one, many)}` : null;

interface GapFormProps {
  log: GapLog;
  left: number;
  /** Shows the next log. */
  onNext: () => void;
  onFilled: () => void;
}

function GapForm({ log, left, onNext, onFilled }: GapFormProps) {
  const queryClient = useQueryClient();
  const { formatDateOnly } = useDateFormatting();
  const languages = useImmersionLanguages();
  const firstInput = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({ hours: '', minutes: '', chars: '', pages: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => firstInput.current?.focus(), []);

  const save = useMutation({
    mutationFn: (changes: IUpdateLogRequest) => updateLogFn(log._id, changes),
    onSuccess: () => {
      invalidateChangedLogs(queryClient);
      onFilled();
      onNext();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const complete = useMutation({
    mutationFn: () => updateLogFn(log._id, { checked: [...(log.checked ?? []), 'gaps'] }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['logs'] });
      onNext();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const isBusy = save.isPending || complete.isPending;

  const title = getMediaDisplayTitle(log.media, log.mediaTitle || log.description || 'Untitled Log');
  const language = logLanguage(log);
  const about = [
    MEDIA_TYPE_LABELS[log.type],
    languages.length > 1 || language !== languages[0] ? languageName(language) : null,
    log.unknownDate ? 'Unknown date' : formatDateOnly(log.date),
  ];
  const amounts = [
    log.time ? minutesText(log.time) : null,
    amountText(log.chars, 'character', 'characters'),
    amountText(log.pages, 'page', 'pages'),
    log.volume ? `volume ${log.volume}` : null,
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const number = (name: keyof typeof values) => Number(values[name]) || 0;
    const typed = {
      time: number('hours') * 60 + number('minutes'),
      chars: number('chars'),
      pages: number('pages'),
    };
    const problems = validateUpdateLogData({
      description: title,
      type: log.type,
      hours: number('hours'),
      minutes: number('minutes'),
      episodes: 0,
      volume: 0,
      chars: typed.chars,
      pages: typed.pages,
    }).errors;
    if (!typed.time && !typed.chars && !typed.pages) problems.form = 'Enter an amount.';
    setErrors(problems);
    if (Object.keys(problems).length) return;
    const changes: IUpdateLogRequest = {};
    if (typed.time) changes.time = typed.time;
    if (typed.chars) changes.chars = typed.chars;
    if (typed.pages) changes.pages = typed.pages;
    const { type, time, chars, pages, episodes } = log;
    const marks = await askAboutOddLog({ type, time, chars, pages, episodes, ...changes }, log);
    if (marks) save.mutate({ ...changes, ...marks });
  };

  const formError = errors.form ?? errors.time;
  return (
    <form onSubmit={submit} className="card surface" aria-label={`Fill in ${title}`}>
      <div className="card-body gap-4 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <MediaCover type={log.type} media={log.media} className="h-20 w-14" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold break-words">{title}</h2>
            <p className="text-sm text-base-content/70">{about.filter(Boolean).join(', ')}</p>
            <p className="mt-1 font-semibold tabular-nums">{amounts.filter(Boolean).join(', ')}</p>
          </div>
          <span className="shrink-0 text-sm text-base-content/70 tabular-nums">{numberText(left)} left</span>
        </div>
        <div className="grid grid-cols-2 gap-x-3">
          {INPUTS.filter(({ field }) => log.missing.includes(field)).map(({ name, label }, index) => (
            <Field key={name} label={label} error={errors[name]}>
              {(id) => (
                <input
                  id={id}
                  ref={index === 0 ? firstInput : undefined}
                  type="number"
                  min="0"
                  inputMode="numeric"
                  className="input w-full focus:input-primary"
                  value={values[name]}
                  onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        {formError && (
          <p role="alert" className="text-sm text-error">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={complete.isPending}>
            Save and next
          </Button>
          <Button appearance="ghost" disabled={isBusy} onClick={onNext}>
            Skip
          </Button>
          <Button
            appearance="outline"
            className="sm:ml-auto"
            loading={complete.isPending}
            disabled={save.isPending}
            onClick={() => complete.mutate()}
          >
            Mark as complete
          </Button>
        </div>
      </div>
    </form>
  );
}

/** The logs that miss an amount, one after another. */
export default function GapForms({ onFilled }: { onFilled: () => void }) {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  // The list stays as it is during the visit, so a new log does not replace the open form. Its key
  // has no "logs", because each change of a log refreshes those keys.
  const gaps = useInfiniteQuery({
    queryKey: ['logGaps'],
    queryFn: ({ pageParam }) => getLogCheckFn({ gapsAfter: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.gaps.next ?? undefined,
    staleTime: Infinity,
    gcTime: 0,
    meta: { silentError: true },
  });
  const { hasNextPage, isFetching, isError, fetchNextPage } = gaps;
  const log = gaps.data?.pages.flatMap((page) => page.gaps.logs).find(({ _id }) => !done.has(_id));
  const needsMore = !log && hasNextPage && !isFetching && !isError;
  useEffect(() => {
    if (needsMore) void fetchNextPage();
  }, [needsMore, fetchNextPage]);

  if (log)
    return (
      <GapForm
        key={log._id}
        log={log}
        left={Math.max(1, gaps.data!.pages[0].gaps.total - done.size)}
        onNext={() => setDone((current) => new Set(current).add(log._id))}
        onFilled={onFilled}
      />
    );
  if (isError)
    return (
      <QueryError error={gaps.error} onRetry={() => void (gaps.data ? fetchNextPage() : gaps.refetch())} retrying={isFetching} />
    );
  if (isFetching || hasNextPage) return <PageLoader />;
  return (
    <p className="surface-muted p-6 text-center text-base-content/70">
      {done.size ? 'That was the last log with a gap.' : 'No logs with gaps.'}
    </p>
  );
}
