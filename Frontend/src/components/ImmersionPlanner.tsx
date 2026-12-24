import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pencil, Target, Trash2 } from 'lucide-react';
import {
  deleteImmersionForecastFn,
  getImmersionForecastsFn,
} from '../api/trackerApi';
import { IImmersionForecast } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { textLang } from '../utils/mediaTitle';
import Button from './ui/Button';
import ForecastModal from './ForecastModal';
import Modal from './ui/Modal';
import { FORECAST_UNIT_LABELS } from '../constants/labels';

const FORECAST_STATUS_LABELS = {
  completed: 'Completed',
  behind: 'Behind',
  on_track: 'On track',
  overdue: 'Overdue',
};

const STATUS_CLASS = {
  on_track: 'badge badge-success badge-sm',
  behind: 'badge badge-warning badge-sm',
  completed: 'badge badge-success badge-sm',
  overdue: 'badge badge-error badge-sm',
} as const;

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours ? `${hours}h ${mins}m` : `${mins}m`;
}

export default function ImmersionPlanner() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<IImmersionForecast | undefined>();
  const [pendingDelete, setPendingDelete] = useState<IImmersionForecast>();
  const { data, isLoading } = useQuery({
    queryKey: ['immersionForecasts'],
    queryFn: getImmersionForecastsFn,
  });
  const remove = useMutation({
    mutationFn: deleteImmersionForecastFn,
    onSuccess: () => {
      setPendingDelete(undefined);
      return queryClient.invalidateQueries({ queryKey: ['immersionForecasts'] });
    },
  });

  if (isLoading) {
    return <div className="skeleton h-40 w-full" />;
  }
  // Forecasts need a server that stores them. Without one, the section stays hidden.
  if (!data) return null;


  return (
    <section className="mt-8 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Target className="w-6 h-6 text-secondary shrink-0" />
            <h2 className="text-2xl leading-tight font-bold tracking-tight">
              Immersion Planner
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-base-content/70 mt-1.5">
            Finish media on time with a daily target that adapts to your progress.
          </p>
        </div>
        {data?.canManage && (
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            New forecast
          </Button>
        )}
      </div>

      {data?.canManage && !data.forecasts.length && (
        <div className="surface-muted p-6 text-center">
          <p className="font-medium">No forecasts yet</p>
          <p className="text-sm text-base-content/70 mt-1">
            Choose measurable media and a finish date. Your daily target adapts as you log.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data?.forecasts.map((forecast) => {
          const progress = forecast.progress;
          return (
            <article key={forecast._id} className="card surface card-sm">
              <div className="card-body gap-4">
                <div className="flex items-start gap-3">
                  {forecast.mediaImage && (
                    <img
                      src={forecast.mediaImage}
                      alt=""
                      className="w-12 h-16 object-cover rounded-field"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold truncate" lang={textLang(forecast.mediaTitle, forecast.originalLanguage)}>
                      {forecast.mediaTitle}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className={STATUS_CLASS[progress.status]}>
                        {FORECAST_STATUS_LABELS[progress.status]}
                      </span>
                      <span className="text-xs text-base-content/70 flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        {new Date(
                          `${forecast.targetDate.slice(0, 10)}T00:00:00`
                        ).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {data.canManage && (
                      <Button
                        appearance="ghost"
                        size="sm"
                        shape="square"
                        aria-label="Edit"
                        onClick={() => setEditing(forecast)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      appearance="ghost"
                      size="sm"
                      shape="square"
                      aria-label="Delete"
                      onClick={() => setPendingDelete(forecast)}
                    >
                      <Trash2 className="w-4 h-4 text-error" />
                    </Button>
                  </div>
                </div>

                <progress
                  className="progress progress-primary w-full"
                  value={progress.percentage}
                  max="100"
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-base-content/70">Remaining</p>
                    <p className="font-bold tabular-nums">
                      {Math.ceil(progress.remaining).toLocaleString()} {FORECAST_UNIT_LABELS[forecast.metric]}
                    </p>
                  </div>
                  <div>
                    <p className="text-base-content/70">Recommended daily</p>
                    <p className="font-bold tabular-nums">
                      {progress.requiredPerDay.toLocaleString()} {FORECAST_UNIT_LABELS[forecast.metric]}
                    </p>
                  </div>
                  <div>
                    <p className="text-base-content/70">Estimated time</p>
                    <p className="font-bold tabular-nums">
                      {progress.estimatedMinutes === null
                        ? 'Not enough data'
                        : formatDuration(progress.estimatedMinutes)}
                    </p>
                  </div>
                </div>
                {progress.behindBy > 0 && progress.status === 'behind' && (
                  <div role="alert" className="alert alert-warning py-2 text-sm">
                    <span>
                      {`You are ${progress.behindBy.toLocaleString()} ${FORECAST_UNIT_LABELS[forecast.metric]} behind the original plan.`}
                    </span>
                  </div>
                )}
                {remove.isError && (
                  <p className="text-sm text-error">{getApiErrorMessage(remove.error)}</p>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <ForecastModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
      <ForecastModal
        open={Boolean(editing)}
        forecast={editing}
        onClose={() => setEditing(undefined)}
      />
      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(undefined)}
        title="Delete forecast?"
        actions={
          <>
            <Button appearance="ghost" onClick={() => setPendingDelete(undefined)}>
              Cancel
            </Button>
            <Button
              variant="error"
              loading={remove.isPending}
              onClick={() => pendingDelete && remove.mutate(pendingDelete._id)}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-base-content/70">
          {`This permanently deletes the forecast for ${pendingDelete?.mediaTitle ?? ''}.`}
        </p>
        {remove.isError && (
          <p className="text-sm text-error mt-3">{getApiErrorMessage(remove.error)}</p>
        )}
      </Modal>
    </section>
  );
}
