import FailedSources from './FailedSources';
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import {
  createImmersionForecastFn,
  getImmersionForecastTargetAvailabilityFn,
  multiSearchMediaFn,
  previewImmersionForecastFn,
  updateImmersionForecastFn,
} from '../api/trackerApi';
import {
  IImmersionForecast,
  ImmersionForecastMetric,
  IMediaDocument,
  SearchResultType,
} from '../types';
import { useDebounce } from '../hooks/useDebounce';
import { useTimezone } from '../hooks/useTimezone';
import { addDays } from '../stem/studyDays';
import { getDayKeyInTimezone } from '../utils/timezone';
import { useUserDataStore } from '../store/userData';
import { getApiErrorMessage } from '../utils/apiError';
import Modal from './ui/Modal';
import Field from './ui/Field';
import Button from './ui/Button';
import DatePickerInput from './ui/DatePickerInput';
import RowButton from './ui/RowButton';
import { FORECAST_UNIT_LABELS } from '../constants/labels';
import { getMediaDisplayTitle, titleLang, textLang } from '../utils/mediaTitle';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

type InitialMedia = Pick<
  IMediaDocument,
  'contentId' | 'type' | 'title' | 'contentImage' | 'isAdult' | 'trackLanguage'
>;

const dayAfterToday = (timezone: string) => addDays(getDayKeyInTimezone(new Date(), timezone), 1);

function metricsForMedia(type: IMediaDocument['type']): ImmersionForecastMetric[] {
  if (type === 'anime' || type === 'tv show') return ['episodes'];
  if (type === 'movie') return ['minutes'];
  if (type === 'manga' || type === 'light-novel') {
    return ['volumes', 'pages', 'chars'];
  }
  if (type === 'book') return ['pages', 'chars'];
  return ['chars', 'minutes'];
}

function defaultMetric(type: IMediaDocument['type']): ImmersionForecastMetric {
  return metricsForMedia(type)[0];
}

function formatForecastDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export default function ForecastModal({
  open,
  onClose,
  initialMedia,
  forecast,
}: {
  open: boolean;
  onClose: () => void;
  initialMedia?: InitialMedia;
  forecast?: IImmersionForecast;
}) {
  const { user } = useUserDataStore();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultType[]>([]);
  const [selected, setSelected] = useState<InitialMedia | null>(null);
  const { timezone } = useTimezone();
  const tomorrow = dayAfterToday(timezone);
  const [targetDate, setTargetDate] = useState(tomorrow);
  const [targetMetric, setTargetMetric] = useState<ImmersionForecastMetric>(
    initialMedia ? defaultMetric(initialMedia.type) : 'chars'
  );
  const [manualTotal, setManualTotal] = useState('');
  const [resolvedTarget, setResolvedTarget] = useState<{
    metric: ImmersionForecastMetric;
    total: number;
  } | null | undefined>(undefined);
  const [paceWarning, setPaceWarning] = useState<{
    estimatedMinutes: number;
    availableMinutes: number;
  } | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const debouncedQuery = useDebounce(query, 300);
  const canManage = Boolean(user);

  useEffect(() => {
    if (!open) return;
    setSelected(initialMedia ?? null);
    setQuery('');
    setResults([]);
    setTargetDate(forecast?.targetDate.slice(0, 10) ?? dayAfterToday(timezone));
    setTargetMetric(
      forecast?.metric ?? (initialMedia ? defaultMetric(initialMedia.type) : 'chars')
    );
    setManualTotal(forecast ? String(forecast.targetTotal) : '');
    setResolvedTarget(undefined);
    setPaceWarning(null);
  }, [forecast, initialMedia, open, timezone]);

  useEffect(() => {
    if (!open || !selected || forecast) {
      setResolvedTarget(undefined);
      return;
    }
    let active = true;
    setResolvedTarget(undefined);
    getImmersionForecastTargetAvailabilityFn(
      selected.contentId,
      selected.type
    )
      .then(({ target }) => {
        if (active) {
          setResolvedTarget(target);
          if (target) setTargetMetric(target.metric);
        }
      })
      .catch(() => {
        if (active) setResolvedTarget(null);
      });
    return () => {
      active = false;
    };
  }, [forecast, open, selected]);

  const requiresManualTotal =
    resolvedTarget === null ||
    (resolvedTarget !== undefined &&
      resolvedTarget !== null &&
      targetMetric !== resolvedTarget.metric);

  useEffect(() => {
    if (!open || selected || debouncedQuery.trim().length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    setSearchError('');
    multiSearchMediaFn({ search: debouncedQuery.trim(), perPage: 12 })
      .then((items) => {
        if (active) setResults(items.filter((item) => item.type !== 'video'));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setResults([]);
        setSearchError(getApiErrorMessage(error));
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, open, selected]);

  const mutation = useMutation({
    mutationFn: () => {
      if (forecast) {
        return updateImmersionForecastFn(forecast._id, {
          targetDate,
          metric: targetMetric,
          targetTotal: Number(manualTotal),
        });
      }
      if (!selected) throw new Error('Select media first');
      return createImmersionForecastFn({
        mediaId: selected.contentId,
        mediaType: selected.type,
        language: selected.trackLanguage,
        targetDate,
        metric: targetMetric,
        targetTotal: manualTotal.trim() ? Number(manualTotal) : undefined,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['immersionForecasts'] });
      onClose();
    },
  });

  const previewMutation = useMutation({
    mutationFn: previewImmersionForecastFn,
    onSuccess: (preview) => {
      if (
        preview.estimatedMinutes !== null &&
        preview.estimatedMinutes > preview.availableMinutes
      ) {
        setPaceWarning({
          estimatedMinutes: preview.estimatedMinutes,
          availableMinutes: preview.availableMinutes,
        });
      } else {
        mutation.mutate();
      }
    },
  });

  const { reset: forgetSave } = mutation;
  const { reset: forgetPreview } = previewMutation;
  useEffect(() => {
    if (!open) return;
    forgetSave();
    forgetPreview();
  }, [open, forgetSave, forgetPreview]);

  const checkPaceAndSubmit = () => {
    const mediaId = forecast?.mediaId ?? selected?.contentId;
    const mediaType = forecast?.mediaType ?? selected?.type;
    if (!mediaId || !mediaType) return;
    setPaceWarning(null);
    previewMutation.mutate({
      mediaId,
      mediaType,
      language: forecast ? forecast.language : selected?.trackLanguage,
      targetDate,
      metric: targetMetric,
      targetTotal: manualTotal.trim() ? Number(manualTotal) : undefined,
    });
  };

  const actions = canManage ? (
    paceWarning ? (
      <>
        <Button appearance="ghost" onClick={() => setPaceWarning(null)}>
          Cancel and edit
        </Button>
        <Button
          variant="primary"
          loading={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {forecast ? 'Save anyway' : 'Create anyway'}
        </Button>
      </>
    ) : (
      <>
        <Button appearance="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          loading={mutation.isPending || previewMutation.isPending}
          disabled={
            (!forecast && !selected) ||
            !targetDate ||
            (!forecast && resolvedTarget === undefined) ||
            (!forecast && requiresManualTotal && !manualTotal.trim()) ||
            (Boolean(forecast) && !manualTotal.trim()) ||
            (manualTotal.trim() !== '' &&
              (!Number.isFinite(Number(manualTotal)) || Number(manualTotal) <= 0))
          }
          onClick={checkPaceAndSubmit}
        >
          {forecast ? 'Save Changes' : 'Create forecast'}
        </Button>
      </>
    )
  ) : undefined;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={forecast ? 'Edit finish goal' : 'Plan a finish date'}
      actions={actions}
      size="lg"
    >
      {canManage && (
        <div className="space-y-4">
          {!forecast && !selected && (
            <Field label="Media">
              {(id) => (
                <label className="input w-full" htmlFor={id}>
                  <Search className="w-4 h-4 opacity-50" />
                  <input
                    id={id}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search anime, books, VNs…"
                  />
                </label>
              )}
            </Field>
          )}

          {!forecast && !selected && query.trim().length >= 2 && (
            <div className="surface-muted max-h-64 overflow-y-auto p-1">
              {!searching && <FailedSources search={debouncedQuery} />}
              {searching ? (
                <p className="p-4 text-sm text-base-content/70">
                  Searching…
                </p>
              ) : results.length ? (
                results.map((media) => (
                  <RowButton
                    key={`${media.type}:${media.contentId}`}
                    onClick={() => {
                      setSelected(media);
                      setTargetMetric(defaultMetric(media.type));
                      setManualTotal('');
                      setPaceWarning(null);
                    }}
                  >
                    {media.contentImage ? (
                      <img
                        src={media.contentImage}
                        alt=""
                        className="w-10 h-14 object-cover rounded-field"
                      />
                    ) : (
                      <div className="w-10 h-14 bg-base-300 rounded-field" />
                    )}
                    <span className="min-w-0">
                      <span className="block font-medium truncate" lang={titleLang(media)}>
                        {getMediaDisplayTitle(media)}
                      </span>
                      <span className="block text-xs opacity-60">
                        {MEDIA_TYPE_LABELS[media.type]}
                      </span>
                    </span>
                  </RowButton>
                ))
              ) : searchError ? (
                <p className="p-4 text-sm text-error" role="alert">
                  {searchError}
                </p>
              ) : (
                <p className="p-4 text-sm text-base-content/70">
                  No matching media found
                </p>
              )}
            </div>
          )}

          {(selected || forecast) && (
            <div className="surface-muted flex items-center gap-3 p-3">
              {selected?.contentImage || forecast?.mediaImage ? (
                <img
                  src={selected?.contentImage || forecast?.mediaImage}
                  alt=""
                  className="w-12 h-16 object-cover rounded-field"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p
                  className="font-semibold truncate"
                  lang={selected ? titleLang(selected) : textLang(forecast?.mediaTitle, forecast?.originalLanguage)}
                >
                  {selected ? getMediaDisplayTitle(selected) : forecast?.mediaTitle}
                </p>
                <p className="text-xs text-base-content/70">
                  {selected
                    ? MEDIA_TYPE_LABELS[selected.type]
                    : forecast && MEDIA_TYPE_LABELS[forecast.mediaType]}
                </p>
              </div>
              {!initialMedia && !forecast && (
                <Button size="sm" appearance="ghost" onClick={() => setSelected(null)}>
                  Change
                </Button>
              )}
            </div>
          )}

          {(selected || forecast) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="Completion metric"
                required={Boolean(forecast) || requiresManualTotal}
              >
                {(id) => (
                  <select
                    id={id}
                    className="select w-full"
                    value={targetMetric}
                    disabled={!forecast && resolvedTarget === undefined}
                    required={Boolean(forecast) || requiresManualTotal}
                    onChange={(event) => {
                      setTargetMetric(
                        event.target.value as ImmersionForecastMetric
                      );
                      setPaceWarning(null);
                    }}
                  >
                    {metricsForMedia(
                      selected?.type ?? forecast!.mediaType
                    ).map((metric) => (
                      <option key={metric} value={metric}>
                        {FORECAST_UNIT_LABELS[metric]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field
                label="Target amount"
                required={Boolean(forecast) || requiresManualTotal}
              >
                {(id) => (
                  <input
                    id={id}
                    className="input w-full"
                    type="number"
                    min="1"
                    step="1"
                    value={manualTotal}
                    required={Boolean(forecast) || requiresManualTotal}
                    onChange={(event) => {
                      setManualTotal(event.target.value);
                      setPaceWarning(null);
                    }}
                    placeholder="e.g. 24"
                  />
                )}
              </Field>
            </div>
          )}

          {!forecast && selected && (
            <p className="text-sm text-base-content/70" role="status">
              {resolvedTarget === undefined
                ? 'Checking media data…'
                : resolvedTarget
                  ? `The media data lists ${resolvedTarget.total.toLocaleString()} ${FORECAST_UNIT_LABELS[resolvedTarget.metric]}. Leave this blank to use it, or enter your own target.`
                  : 'No total was found in the media data. Enter your desired goal.'}
            </p>
          )}

          {(selected || forecast) && (
            <Field label="Finish by" required>
              {(id) => (
                <DatePickerInput
                  id={id}
                  value={targetDate}
                  onChange={(value) => {
                    setTargetDate(value);
                    setPaceWarning(null);
                  }}
                  min={tomorrow}
                  required
                  ariaLabel="Finish by"
                  className="focus:input-primary"
                />
              )}
            </Field>
          )}

          {paceWarning && (
            <div role="alert" className="alert alert-warning">
              <span>
                {`This goal is estimated to take ${formatForecastDuration(paceWarning.estimatedMinutes)} of immersion, but only ${formatForecastDuration(paceWarning.availableMinutes)} remain until your target date. If the target or date is wrong, cancel and edit it. You can still proceed.`}
              </span>
            </div>
          )}

          {mutation.isError && (
            <div role="alert" className="alert alert-error">
              <span>{getApiErrorMessage(mutation.error)}</span>
            </div>
          )}
          {previewMutation.isError && (
            <div role="alert" className="alert alert-error">
              <span>{getApiErrorMessage(previewMutation.error)}</span>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
