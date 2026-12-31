import Spinner from './ui/Spinner';
import DropdownSelect from './ui/DropdownSelect';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getDailyGoalsFn,
  getLongTermGoalsFn,
  updateLongTermGoalFn,
  deleteLongTermGoalFn
} from '../api/trackerApi';
import { ILongTermGoal } from '../types';
import { mediaTypesForGoal } from '../utils/goalMediaTypes';

import {
  Trash,
  Pencil,
  Clock5,
  BookCheck,
  BookOpen,
  Play,
  FileText,
  CircleCheck,
  Settings,
  EllipsisVertical,
  Target,
  TrendingUp,
  TrendingDown,
  CalendarClock,
  Trophy
} from 'lucide-react';

import GoalsModal from './GoalsModal';
import ActionMenu from './ui/ActionMenu';
import DatePickerInput from './ui/DatePickerInput';
import Field from './ui/Field';
import GoalPeriodPresets from './GoalPeriodPresets';
import {
  goalDateKey,
  goalInputDate,
  type GoalPeriod
} from '../utils/goalPeriod';
import { parseDateValue } from '../utils/dateInput';
import { goalUnit } from '../utils/goalUnits';
import { getApiErrorMessage } from '../utils/apiError';
import { toast } from 'react-toastify';
import { daysPerTitle, goalTimeframePace } from '../utils/goalPace';
import { useUserDataStore } from '../store/userData';
import { languageName } from '../utils/immersionLanguages';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { dayText } from '../utils/period';
import { plural } from '../utils/plural';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { dropdownKeys } from '../utils/menuKeys';
import ModalBackdrop from './ui/ModalBackdrop';

const goalTypeConfig = {
  time: {
    label: 'Time',
    icon: Clock5,
    color: 'text-primary'
  },
  chars: {
    label: 'Characters',
    icon: BookOpen,
    color: 'text-secondary'
  },
  episodes: {
    label: 'Episodes',
    icon: Play,
    color: 'text-accent'
  },
  pages: {
    label: 'Pages',
    icon: FileText,
    color: 'text-info'
  },
  titles: {
    label: 'Finished titles',
    icon: BookCheck,
    color: 'text-primary'
  }
};

/** The goals with dates that show before the user asks for all. */
const FEW_GOALS = 3;

function ImmersionGoals({ username }: { username: string | undefined }) {
  const languages = useImmersionLanguages();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const [editingGoal, setEditingGoal] = useState<ILongTermGoal | null>(null);
  const [editPeriod, setEditPeriod] = useState<GoalPeriod>({
    startDate: '',
    targetDate: ''
  });
  const [editPeriodErrors, setEditPeriodErrors] = useState<
    Record<string, string>
  >({});
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [goalToDelete, setGoalToDelete] = useState<ILongTermGoal | null>(null);
  const { user: loggedInUser } = useUserDataStore();
  const timeZone =
    loggedInUser?.settings?.timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone;

  const queryClient = useQueryClient();

  const { data: goalsData, isLoading } = useQuery({
    queryKey: [username, 'dailyGoals'],
    queryFn: () => getDailyGoalsFn(username),
    staleTime: 5 * 60 * 1000
  });

  const { data: longTermGoalsData, isLoading: isLoadingLongTerm } = useQuery({
    queryKey: [username, 'longTermGoals'],
    queryFn: () => getLongTermGoalsFn(username),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchInterval: 10 * 60 * 1000 // Refetch every 10 minutes for dynamic updates
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: deleteLongTermGoalFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [username, 'longTermGoals'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error))
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({
      goalId,
      goal
    }: {
      goalId: string;
      goal: Partial<ILongTermGoal>;
    }) => updateLongTermGoalFn(goalId, goal),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [username, 'longTermGoals'] });
      setIsEditModalOpen(false);
      setEditingGoal(null);
    },
    onError: (error) => toast.error(getApiErrorMessage(error))
  });

  const handleConfirmDeleteGoal = () => {
    if (!goalToDelete?._id) return;
    deleteMutation.mutate(goalToDelete._id, {
      onSuccess: () => {
        setGoalToDelete(null);
      }
    });
  };

  const handleEditGoal = (goal: ILongTermGoal) => {
    setEditingGoal(goal);
    setEditPeriod({
      startDate: goalInputDate(goal.startDate),
      targetDate: goalInputDate(goal.targetDate)
    });
    setEditPeriodErrors({});
    setIsEditModalOpen(true);
  };

  const formatProgress = (value: number, type: string) => {
    if (type === 'chars') {
      if (value >= 1000000) {
        return (value / 1000000).toFixed(1) + 'M';
      }
      if (value >= 1000) {
        return (value / 1000).toFixed(0) + 'k';
      }
      return value.toLocaleString();
    }
    if (type === 'time') {
      const totalMinutes = Math.round(value);
      if (totalMinutes >= 60) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
      }
      return `${totalMinutes}min`;
    }
    return value.toString();
  };

  const formatLongTermProgress = (value: number, type: string) => {
    if (type === 'chars') {
      if (value >= 1000000) {
        return (value / 1000000).toFixed(1) + 'M';
      } else if (value >= 1000) {
        return (value / 1000).toFixed(1) + 'K';
      }
      return Math.round(value).toString();
    }
    if (type === 'time') {
      const totalMinutes = Math.round(value);
      if (totalMinutes >= 60) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
      }
      return `${totalMinutes}min`;
    }
    return value.toLocaleString();
  };

  const longTermName = ({ type, totalTarget }: ILongTermGoal) => {
    const amount = formatLongTermProgress(totalTarget, type);
    const text = type === 'time' ? amount : `${amount} ${goalUnit(type, totalTarget)}`;
    return type === 'titles' ? `Finish ${text}` : `${text} ${goalTypeConfig[type].label} Goal`;
  };

  const getRemainingTimeText = (
    goal: {
      targetDate: string | Date;
      progress?: { remainingDays: number };
    },
    isCompleted = false
  ) => {
    if (!goal.progress) return '';

    // The server clamps remainingDays to a minimum of 0, so a past-due date
    // reports 0 days the same as an actual same-day deadline. Compare the
    // target date to today directly to distinguish "Due today!" from overdue.
    const targetDay = goalInputDate(goal.targetDate);
    const today = goalDateKey(new Date(), timeZone);
    if (!isCompleted && targetDay < today) return 'Overdue';

    const days = goal.progress.remainingDays;
    if (days === 0) return 'Due today!';
    if (days === 1) return '1 day left';
    if (days < 7) return `${days} ${plural(days, 'day', 'days')} left`;
    if (days < 30) {
      const weeks = Math.ceil(days / 7);
      return `${weeks} ${plural(weeks, 'week', 'weeks')} left`;
    }

    // Use average calendar month length so values like 364 days show 12 months.
    const averageDaysPerMonth = 365.2425 / 12;
    const months = Math.max(1, Math.ceil(days / averageDaysPerMonth));
    return months === 1 ? '1 month left' : `${months} months left`;
  };

  const getProgressPercentage = (current: number, target: number) => {
    return Math.min((current / target) * 100, 100);
  };

  const activeGoals = goalsData?.goals.filter((goal) => goal.isActive) || [];
  const dailyGoals = activeGoals.filter(
    (goal) => (goal.cadence || 'daily') === 'daily'
  );
  const weeklyGoals = activeGoals.filter((goal) => goal.cadence === 'weekly');
  const activeLongTermGoals =
    longTermGoalsData?.goals.filter((goal) => goal.isActive) || [];
  const pausedLongTermGoals =
    longTermGoalsData?.goals.filter((goal) => !goal.isActive) || [];
  const hasAnyActiveGoals =
    activeGoals.length > 0 || activeLongTermGoals.length > 0;

  if (isLoading || isLoadingLongTerm) {
    return (
      <div className="card surface">
        <div className="card-body">
          <div className="flex justify-center">
            <Spinner size="lg" className="text-primary" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {!hasAnyActiveGoals && (
        <div className="card surface">
          <div className="card-body text-center py-10">
            <h3 className="text-xl font-bold text-base-content">
              No active goals yet
            </h3>
            <p className="text-base-content/70 mt-2 mb-5">
              Create your first daily, weekly, or custom period goal and start tracking your progress.
            </p>
            <div className="flex justify-center">
              <button
                onClick={() => setIsModalOpen(true)}
                className="btn btn-primary"
              >
                Create goal
              </button>
            </div>
          </div>
        </div>
      )}

      {activeGoals.length > 0 && (
        <div className="card surface">
          <div className="card-body">
            <div className="flex justify-between items-center mb-6">
              <h2 className="card-title text-2xl">Immersion Goals</h2>
              <button
                onClick={() => setIsModalOpen(true)}
                className="btn btn-ghost btn-sm"
                title="Manage Goals"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>

            {[
              { cadence: 'daily' as const, goals: dailyGoals },
              { cadence: 'weekly' as const, goals: weeklyGoals }
            ].map(
              ({ cadence, goals }) =>
                goals.length > 0 && (
                  <div className="mb-6" key={cadence}>
                    <h3 className="text-lg font-semibold mb-3">
                      {cadence === 'weekly' ? "This Week's Progress" : "Today's Progress"}
                    </h3>
                    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
                      {goals.map((goal) => {
                        const current =
                          goalsData?.goalProgress?.[goal._id ?? ''] ?? 0;
                        const isCompleted = current >= goal.target;
                        const percentage = getProgressPercentage(
                          current,
                          goal.target
                        );
                        const config = goalTypeConfig[goal.type];
                        const Icon = config.icon;

                        return (
                          <div
                            key={goal._id}
                            className={`rounded-lg bg-base-200 p-4 pr-16 relative ${
                              isCompleted ? 'border-2 border-success' : ''
                            }`}
                          >
                            <div className="absolute right-4 top-4 shrink-0">
                              {isCompleted ? (
                                <CircleCheck className="w-8 h-8 text-success" />
                              ) : (
                                <Icon className={`w-8 h-8 ${config.color}`} />
                              )}
                            </div>
                            <div className="text-xs font-medium text-base-content/70">
                              {config.label}
                            </div>
                            <div className="text-xs text-base-content/70">
                              {goal.mediaType
                                ? MEDIA_TYPE_LABELS[goal.mediaType]
                                : 'All Media Types'}
                              {goal.language &&
                                ` · ${languageName(goal.language)}`}
                            </div>
                            <div
                              className={`mt-1 text-lg font-bold tabular-nums leading-tight whitespace-nowrap ${
                                isCompleted ? 'text-success' : config.color
                              }`}
                            >
                              {formatProgress(current, goal.type)}
                            </div>
                            <div className="mt-1 text-sm text-base-content/70 break-words">
                              of {formatProgress(goal.target, goal.type)}{' '}
                              {goal.type !== 'time' ? goalUnit(goal.type, goal.target) : ''}
                            </div>
                            <div className="w-full bg-base-300 rounded-full h-2 mt-2">
                              <div
                                className={`h-2 rounded-full transition-all duration-300 ${
                                  isCompleted ? 'bg-success' : 'bg-primary'
                                }`}
                                style={{ width: `${percentage}%` }}
                              ></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
            )}
          </div>
        </div>
      )}

      {activeLongTermGoals.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              <h3 className="text-xl font-bold">Custom Period Goals</h3>
              <span className="badge badge-primary badge-sm">
                {activeLongTermGoals.length}
              </span>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              className="btn btn-ghost btn-xs sm:btn-sm"
            >
              Manage Goals
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {activeLongTermGoals.slice(0, showsAll ? undefined : FEW_GOALS).map((goal) => {
              const progress = goal.progress;
              const config = goalTypeConfig[goal.type];
              const Icon = config.icon;
              const progressPercentage = progress
                ? Math.min(
                    (progress.totalProgress / goal.totalTarget) * 100,
                    100
                  )
                : 0;

              // Get progress based on displayTimeframe
              const getTimeframeProgress = () => {
                if (!progress) return 0;
                switch (goal.displayTimeframe) {
                  case 'weekly':
                    return progress.progressThisWeek || 0;
                  case 'monthly':
                    return progress.progressThisMonth || 0;
                  default:
                    return progress.progressToday || 0;
                }
              };

              const getTimeframeLabel = () => {
                switch (goal.displayTimeframe) {
                  case 'weekly':
                    return 'This Week';
                  case 'monthly':
                    return 'This Month';
                  default:
                    return 'Today';
                }
              };

              const timeframeProgress = getTimeframeProgress();
              const pace = progress
                ? goalTimeframePace({
                    totalTarget: goal.totalTarget,
                    totalProgress: progress.totalProgress,
                    remainingTarget: progress.remainingTarget,
                    remainingDays: progress.remainingDays,
                    requiredPerTimeframe: progress.requiredPerTimeframe,
                    timeframeProgress
                  })
                : null;
              const timeframeProgressPercentage = pace?.percentage ?? 0;

              const timeframeLabel = getTimeframeLabel();
              const titleDays = progress ? daysPerTitle(progress) : null;

              const isCompleted = progressPercentage >= 100;
              const statusColor = isCompleted
                ? 'success'
                : progress?.isOnTrack
                  ? 'success'
                  : 'warning';

              return (
                <div
                  key={goal._id}
                  className={`card bg-base-100 shadow-sm overflow-hidden transition-all duration-200 hover:shadow-lg ${
                    isCompleted ? 'border-2 border-success/30' : ''
                  }`}
                >
                  <div
                    className={`h-1 ${
                      isCompleted
                        ? 'bg-success'
                        : progress?.isOnTrack
                          ? 'bg-primary'
                          : 'bg-warning'
                    }`}
                  />

                  <div className="card-body p-4 sm:p-5 gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex items-center justify-center w-10 h-10 rounded-xl ${
                            isCompleted
                              ? 'bg-success/15'
                              : `bg-${statusColor === 'success' ? 'primary' : 'warning'}/15`
                          }`}
                        >
                          {isCompleted ? (
                            <Trophy className="w-5 h-5 text-success" />
                          ) : (
                            <Icon className={`w-5 h-5 ${config.color}`} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm sm:text-base leading-tight truncate">
                            {longTermName(goal)}
                          </h4>
                          <div className="text-xs text-base-content/70">
                            {goal.mediaType
                              ? MEDIA_TYPE_LABELS[goal.mediaType]
                              : 'All Media Types'}
                            {goal.language &&
                              ` · ${languageName(goal.language)}`}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-base-content/70 mt-0.5">
                            <CalendarClock className="w-3 h-3 flex-shrink-0" />
                            <span>
                              Due{' '}
                              {new Date(goal.targetDate).toLocaleDateString(
                                undefined,
                                {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                  timeZone: 'UTC'
                                }
                              )}
                            </span>
                            {progress && (
                              <>
                                <span className="text-base-content/70">·</span>
                                <span className={`text-${statusColor}`}>
                                  {getRemainingTimeText(goal, isCompleted)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="dropdown dropdown-end" onKeyDown={dropdownKeys}>
                        <div
                          tabIndex={0}
                          role="button"
                          aria-label="Goal options"
                          className="btn btn-ghost btn-xs btn-square"
                        >
                          <EllipsisVertical className="w-4 h-4" />
                        </div>
                        <ul
                          tabIndex={0}
                          className="dropdown-content menu surface-raised z-[1] w-36 p-1"
                        >
                          <li>
                            <button
                              onClick={() => handleEditGoal(goal)}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          </li>
                          <li>
                            <button
                              onClick={() => setGoalToDelete(goal)}
                              className="flex items-center gap-2 text-sm text-error"
                            >
                              <Trash className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>

                    {progress && (
                      <>
                        <div className="space-y-2">
                          <div className="flex items-end justify-between">
                            <div>
                              <span className="text-2xl font-bold tabular-nums">
                                {formatLongTermProgress(
                                  progress.totalProgress,
                                  goal.type
                                )}
                              </span>
                              <span className="text-sm text-base-content/70 ml-1">
                                /{' '}
                                {formatLongTermProgress(
                                  goal.totalTarget,
                                  goal.type
                                )}{' '}
                                {goal.type !== 'time'
                                  ? goalUnit(goal.type, goal.totalTarget)
                                  : ''}
                              </span>
                            </div>
                            <div
                              className={`flex items-center gap-1 text-sm font-semibold ${
                                isCompleted
                                  ? 'text-success'
                                  : progress.isOnTrack
                                    ? 'text-success'
                                    : 'text-warning'
                              }`}
                            >
                              {isCompleted ? (
                                <CircleCheck className="w-4 h-4" />
                              ) : progress.isOnTrack ? (
                                <TrendingUp className="w-4 h-4" />
                              ) : (
                                <TrendingDown className="w-4 h-4" />
                              )}
                              {Math.round(progressPercentage)}%
                            </div>
                          </div>

                          <div className="w-full bg-base-200 rounded-full h-2.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ease-out ${
                                isCompleted
                                  ? 'bg-success'
                                  : progress.isOnTrack
                                    ? 'bg-primary'
                                    : 'bg-warning'
                              }`}
                              style={{ width: `${progressPercentage}%` }}
                            />
                          </div>
                        </div>

                        {titleDays !== null ? (
                          <p className="bg-base-200/60 rounded-xl p-3 text-sm sm:p-4">
                            {titleDays > 1
                              ? `One title every ${titleDays} days to finish in time`
                              : 'One title every day to finish in time'}
                          </p>
                        ) : (
                          <div className="bg-base-200/60 rounded-xl p-3 sm:p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <h5 className="text-sm font-semibold flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    timeframeProgressPercentage >= 100
                                      ? 'bg-success animate-pulse'
                                      : timeframeProgressPercentage >= 50
                                        ? 'bg-primary'
                                        : 'bg-warning'
                                  }`}
                                />
                                {timeframeLabel}
                              </h5>
                              {timeframeProgressPercentage >= 100 ? (
                                <span className="badge badge-success badge-sm gap-1">
                                  <CircleCheck className="w-3 h-3" />
                                  Done
                                </span>
                              ) : (
                                <span className="text-xs text-base-content/70">
                                  {formatLongTermProgress(
                                    pace?.remaining ?? 0,
                                    goal.type
                                  )}{' '}
                                  {goal.type !== 'time'
                                    ? goalUnit(goal.type, pace?.remaining ?? 0)
                                    : ''}{' '}
                                  remaining
                                </span>
                              )}
                            </div>

                            <div className="relative">
                              <div className="w-full bg-base-300 rounded-full h-3 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                                    timeframeProgressPercentage >= 100
                                      ? 'bg-success'
                                      : timeframeProgressPercentage >= 75
                                        ? 'bg-primary'
                                        : timeframeProgressPercentage >= 40
                                          ? 'bg-warning'
                                          : 'bg-error/70'
                                  }`}
                                  style={{
                                    width: `${Math.min(timeframeProgressPercentage, 100)}%`
                                  }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium tabular-nums">
                                {formatLongTermProgress(
                                  timeframeProgress,
                                  goal.type
                                )}
                                {goal.type !== 'time' &&
                                  ` ${goalUnit(goal.type, timeframeProgress)}`}
                              </span>
                              {!pace?.completed && (
                                <span className="text-base-content/70 tabular-nums">
                                  {formatLongTermProgress(
                                    pace?.requirement ?? 0,
                                    goal.type
                                  )}
                                  {goal.type !== 'time' &&
                                    ` ${goalUnit(goal.type, pace?.requirement ?? 0)}`}{' '}
                                  needed
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-base-content/70">
                          <span className="tabular-nums">
                            <span className="font-medium text-base-content/70">
                              Remaining:
                            </span>{' '}
                            {formatLongTermProgress(
                              progress.remainingTarget,
                              goal.type
                            )}
                            {goal.type !== 'time' &&
                              ` ${goalUnit(goal.type, progress.remainingTarget)}`}
                          </span>
                          <span className="text-base-content/20">·</span>
                          <span className="tabular-nums">
                            {`${progress.remainingDays} ${plural(progress.remainingDays, 'day', 'days')} left`}
                          </span>
                          <span className="text-base-content/20">·</span>
                          <span
                            className={`font-medium ${
                              progress.isOnTrack
                                ? 'text-success'
                                : 'text-warning'
                            }`}
                          >
                            {progress.isOnTrack
                              ? 'On track'
                              : 'Behind pace'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {activeLongTermGoals.length > FEW_GOALS && (
            <div className="text-center pt-2">
              <button
                type="button"
                aria-expanded={showsAll}
                onClick={() => setShowsAll(!showsAll)}
                className="btn btn-ghost btn-sm gap-2"
              >
                {showsAll ? 'Show fewer goals' : `View all ${activeLongTermGoals.length} goals`}
              </button>
            </div>
          )}
        </div>
      )}

      {pausedLongTermGoals.length > 0 && (
        <section className="mt-6 space-y-3" aria-label="Inactive goals">
          <h3 className="px-1 text-xl font-bold">Inactive Goals</h3>
          <ul className="surface divide-y divide-base-300 px-4">
            {pausedLongTermGoals.map((goal) => {
              const name = longTermName(goal);
              return (
                <li key={goal._id} className="flex items-center gap-3 py-2.5" aria-label={name}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{name}</p>
                    <p className="text-sm text-base-content/70">
                      {`${dayText(goalInputDate(goal.startDate))} to ${dayText(goalInputDate(goal.targetDate))}`}
                    </p>
                  </div>
                  <ActionMenu
                    label={`Options for the goal ${name}`}
                    actions={[
                      { label: 'Edit', icon: Pencil, onSelect: () => handleEditGoal(goal) },
                      { label: 'Delete', icon: Trash, destructive: true, onSelect: () => setGoalToDelete(goal) }
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <GoalsModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        goals={goalsData?.goals || []}
        username={username}
      />

      {isEditModalOpen && editingGoal && (
        <dialog className="modal modal-bottom sm:modal-middle modal-open">
          <div className="modal-box max-w-md">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/15">
                {(() => {
                  const EditIcon =
                    goalTypeConfig[editingGoal.type]?.icon || Target;
                  return (
                    <EditIcon
                      className={`w-5 h-5 ${goalTypeConfig[editingGoal.type]?.color || 'text-primary'}`}
                    />
                  );
                })()}
              </div>
              <div>
                <h3 className="font-bold text-lg">Edit Goal</h3>
                <p className="text-xs text-base-content/70">
                  {`Adjust your ${goalTypeConfig[editingGoal.type].label.toLowerCase()} target`}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const periodErrors: Record<string, string> = {};
                // A goal can still change after its target date, but a new date must not be in the past.
                const hasNewTarget = editPeriod.targetDate !== goalInputDate(editingGoal.targetDate);
                if (
                  !parseDateValue(editPeriod.targetDate) ||
                  (hasNewTarget && editPeriod.targetDate < goalDateKey(new Date(), timeZone))
                ) {
                  periodErrors.targetDate = 'Target date must be today or later';
                }
                if (
                  !parseDateValue(editPeriod.startDate) ||
                  editPeriod.startDate > editPeriod.targetDate
                ) {
                  periodErrors.startDate = 'Start date must be on or before target date';
                }
                setEditPeriodErrors(periodErrors);
                if (Object.keys(periodErrors).length > 0) return;
                const formData = new FormData(e.currentTarget);
                const updatedGoal = {
                  type: editingGoal.type,
                  mediaType: (formData.get('mediaType') ||
                    null) as ILongTermGoal['mediaType'],
                  // The field is missing while the user learns one language.
                  language: formData.has('language')
                    ? ((formData.get('language') as string) || null)
                    : undefined,
                  totalTarget: Number(formData.get('totalTarget')),
                  startDate: editPeriod.startDate,
                  targetDate: hasNewTarget ? editPeriod.targetDate : undefined,
                  displayTimeframe: formData.get('displayTimeframe') as
                    | 'daily'
                    | 'weekly'
                    | 'monthly',
                  isActive: formData.get('isActive') === 'on'
                };
                updateMutation.mutate({
                  goalId: editingGoal._id!,
                  goal: updatedGoal
                });
              }}
              className="space-y-4"
            >
              <fieldset className="fieldset">
                <legend className="fieldset-legend">
                  Goal Type
                </legend>
                <DropdownSelect
                  name="type"
                  className="select w-full"
                  defaultValue={editingGoal.type}
                  disabled
                >
                  <option value="time">Time (minutes)</option>
                  <option value="chars">Characters</option>
                  <option value="episodes">Episodes</option>
                  <option value="pages">Pages</option>
                  <option value="titles">Finished titles</option>
                </DropdownSelect>
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend">
                  Media Type
                </legend>
                <DropdownSelect
                  name="mediaType"
                  className="select w-full"
                  defaultValue={editingGoal.mediaType ?? ''}
                >
                  <option value="">All Media Types</option>
                  {mediaTypesForGoal(editingGoal.type).map((mediaType) => (
                    <option key={mediaType} value={mediaType}>
                      {MEDIA_TYPE_LABELS[mediaType]}
                    </option>
                  ))}
                </DropdownSelect>
              </fieldset>

              {languages.length > 1 && (
                <Field label="Language">
                  <DropdownSelect
                    name="language"
                    className="select w-full"
                    defaultValue={editingGoal.language ?? ''}
                  >
                    <option value="">All languages</option>
                    {languages.map((code) => (
                      <option key={code} value={code}>
                        {languageName(code)}
                      </option>
                    ))}
                  </DropdownSelect>
                </Field>
              )}

              <fieldset className="fieldset">
                <legend className="fieldset-legend">
                  Total Target
                </legend>
                <input
                  type="number"
                  name="totalTarget"
                  className="input w-full"
                  defaultValue={editingGoal.totalTarget}
                  required
                  min="1"
                />
              </fieldset>

              <GoalPeriodPresets
                timeZone={timeZone}
                onSelect={(period) => {
                  setEditPeriod(period);
                  setEditPeriodErrors({});
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="Start Date"
                  error={editPeriodErrors.startDate}
                >
                  {(id) => (
                    <DatePickerInput
                      id={id}
                      name="startDate"
                      value={editPeriod.startDate}
                      className={
                        editPeriodErrors.startDate ? 'input-error' : ''
                      }
                      onChange={(startDate) => {
                        setEditPeriod((period) => ({ ...period, startDate }));
                        setEditPeriodErrors({});
                      }}
                      required
                    />
                  )}
                </Field>
                <Field
                  label="Target Date"
                  error={editPeriodErrors.targetDate}
                >
                  {(id) => (
                    <DatePickerInput
                      id={id}
                      name="targetDate"
                      value={editPeriod.targetDate}
                      className={
                        editPeriodErrors.targetDate ? 'input-error' : ''
                      }
                      onChange={(targetDate) => {
                        setEditPeriod((period) => ({ ...period, targetDate }));
                        setEditPeriodErrors({});
                      }}
                      required
                    />
                  )}
                </Field>
              </div>

              <fieldset className="fieldset">
                <legend className="fieldset-legend">
                  Display Progress As
                </legend>
                <DropdownSelect
                  name="displayTimeframe"
                  className="select w-full"
                  defaultValue={editingGoal.displayTimeframe}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </DropdownSelect>
              </fieldset>

              <div>
                <label className="label cursor-pointer justify-start gap-3">
                  <input
                    type="checkbox"
                    name="isActive"
                    className="toggle toggle-primary toggle-sm"
                    defaultChecked={editingGoal.isActive}
                  />
                  <span>Active Goal</span>
                </label>
              </div>

              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingGoal(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending ? (
                    <>
                      <Spinner size="sm" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
          <ModalBackdrop
            onClose={() => {
              setIsEditModalOpen(false);
              setEditingGoal(null);
            }}
          />
        </dialog>
      )}

      {goalToDelete && (
        <dialog className="modal modal-bottom sm:modal-middle modal-open">
          <div className="modal-box max-w-md">
            <h3 className="font-bold text-lg mb-2">Delete custom period goal?</h3>
            <p className="text-base-content/70 mb-4">
              {`This will permanently delete your ${goalTypeConfig[goalToDelete.type].label.toLowerCase()} goal.`}
            </p>
            <div className="modal-action">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setGoalToDelete(null)}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-error"
                onClick={handleConfirmDeleteGoal}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? (
                  <>
                    <Spinner size="sm" />
                    Deleting...
                  </>
                ) : (
                  'Delete goal'
                )}
              </button>
            </div>
          </div>
          <ModalBackdrop
            onClose={() => setGoalToDelete(null)}
            disabled={deleteMutation.isPending}
          />
        </dialog>
      )}
    </>
  );
}

export default ImmersionGoals;
