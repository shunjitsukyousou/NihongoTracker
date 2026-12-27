import Spinner from './ui/Spinner';
import DropdownSelect from './ui/DropdownSelect';
import { useState } from 'react';
import Field from './ui/Field';
import DatePickerInput from './ui/DatePickerInput';
import GoalPeriodPresets from './GoalPeriodPresets';
import { goalDateKey, goalInputDate } from '../utils/goalPeriod';
import { parseDateValue } from '../utils/dateInput';
import { useUserDataStore } from '../store/userData';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import {
  createDailyGoalFn,
  deleteDailyGoalFn,
  updateDailyGoalFn,
  createLongTermGoalFn
} from '../api/trackerApi';
import { GoalType, IDailyGoal, ILongTermGoal } from '../types';
import { keptMediaType, mediaTypesForGoal } from '../utils/goalMediaTypes';
import { goalUnit } from '../utils/goalUnits';

import {
  Plus,
  Trash,
  Pencil,
  Save,
  CircleX,
  Clock5,
  BookCheck,
  BookOpen,
  Play,
  FileText,
  X,
  Clock12
} from 'lucide-react';
import GoalLanguageSelect from './GoalLanguageSelect';
import { languageName } from '../utils/immersionLanguages';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

/** Module scope: key names, never text. */
const goalTypeConfig = {
  time: {
    label: 'Time (minutes)',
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

/** The target after a change of the type. The amounts of the other types are too large for titles. */
const targetFor = (type: GoalType, target: number, titles: number) =>
  type === 'titles' ? titles : target;

interface GoalsModalProps {
  isOpen: boolean;
  onClose: () => void;
  goals: IDailyGoal[];
  username: string | undefined;
}

function GoalsModal({ isOpen, onClose, goals, username }: GoalsModalProps) {
  const { user } = useUserDataStore();
  const timeZone =
    user?.settings?.timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [isCreating, setIsCreating] = useState(false);
  const [editingGoal, setEditingGoal] = useState<string | null>(null);
  const [goalDuration, setGoalDuration] = useState<
    'daily' | 'weekly' | 'long-term'
  >('daily');
  const [newGoal, setNewGoal] = useState<
    Omit<IDailyGoal, '_id' | 'createdAt' | 'updatedAt'>
  >({
    type: 'time',
    cadence: 'daily',
    target: 30,
    isActive: true
  });
  const [newLongTermGoal, setNewLongTermGoal] = useState<
    Omit<ILongTermGoal, '_id' | 'createdAt' | 'updatedAt' | 'progress'>
  >({
    type: 'chars',
    totalTarget: 1000000,
    targetDate: new Date(new Date().getFullYear() + 1, 0, 1)
      .toISOString()
      .split('T')[0],
    displayTimeframe: 'daily',
    startDate: goalDateKey(new Date(), timeZone),
    isActive: true
  });
  const [editGoal, setEditGoal] = useState<Partial<IDailyGoal>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dailyGoalToDelete, setDailyGoalToDelete] = useState<IDailyGoal | null>(
    null
  );

  const queryClient = useQueryClient();

  const { mutate: createGoal, isPending: isCreatingGoal } = useMutation({
    mutationFn: createDailyGoalFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [username, 'dailyGoals'] });
      toast.success('Daily goal created successfully!');
      setIsCreating(false);
      setNewGoal({ type: 'time', target: 30, isActive: true });
    },
    onError: (error) => {
      const errorMessage =
        error instanceof AxiosError
          ? error.response?.data?.message
          : 'An error occurred';
      toast.error(errorMessage);
    }
  });

  const { mutate: updateGoal, isPending: isUpdatingGoal } = useMutation({
    mutationFn: ({
      goalId,
      goal
    }: {
      goalId: string;
      goal: Partial<IDailyGoal>;
    }) => updateDailyGoalFn(goalId, goal),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [username, 'dailyGoals'] });
      toast.success('Daily goal updated successfully!');
      setEditingGoal(null);
      setEditGoal({});
    },
    onError: (error) => {
      const errorMessage =
        error instanceof AxiosError
          ? error.response?.data?.message
          : 'An error occurred';
      toast.error(errorMessage);
    }
  });

  const { mutate: deleteGoal, isPending: isDeletingGoal } = useMutation({
    mutationFn: deleteDailyGoalFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [username, 'dailyGoals'] });
      toast.success('Daily goal deleted successfully!');
    },
    onError: (error) => {
      const errorMessage =
        error instanceof AxiosError
          ? error.response?.data?.message
          : 'An error occurred';
      toast.error(errorMessage);
    }
  });

  // Long-term goal mutations
  const { mutate: createLongGoal, isPending: isCreatingLongGoal } = useMutation(
    {
      mutationFn: createLongTermGoalFn,
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [username, 'dailyGoals'] });
        queryClient.invalidateQueries({
          queryKey: [username, 'longTermGoals']
        });
        toast.success('Custom period goal created successfully!');
        setIsCreating(false);
        setNewLongTermGoal({
          type: 'chars',
          totalTarget: 1000000,
          targetDate: new Date(new Date().getFullYear() + 1, 0, 1)
            .toISOString()
            .split('T')[0],
          displayTimeframe: 'daily',
          startDate: goalDateKey(new Date(), timeZone),
          isActive: true
        });
      },
      onError: (error) => {
        const errorMessage =
          error instanceof AxiosError
            ? error.response?.data?.message
            : 'An error occurred';
        toast.error(errorMessage);
      }
    }
  );

  const validateGoal = (
    goal: {
      type: string;
      mediaType?: IDailyGoal['mediaType'];
      language?: string | null;
      target: number;
      cadence?: 'daily' | 'weekly';
    },
    isEdit = false
  ) => {
    const validationErrors: Record<string, string> = {};

    if (goal.target <= 0) {
      validationErrors.target = 'Target must be greater than 0';
    }

    const targetScale = goal.cadence === 'weekly' ? 7 : 1;
    if (goal.type === 'time' && goal.target > 1440 * targetScale) {
      validationErrors.target = 'Daily time target cannot exceed 24 hours (1440 minutes)';
    }

    if (goal.type === 'chars' && goal.target > 100000 * targetScale) {
      validationErrors.target = 'Daily character target seems unreasonably high (max: 100,000)';
    }

    if (goal.type === 'episodes' && goal.target > 50 * targetScale) {
      validationErrors.target = 'Daily episode target seems unreasonably high (max: 50)';
    }

    if (goal.type === 'pages' && goal.target > 500 * targetScale) {
      validationErrors.target = 'Daily page target seems unreasonably high (max: 500)';
    }

    // Check for duplicate goal types when creating
    if (!isEdit) {
      const existingGoal = goals.find(
        (g) =>
          g.type === goal.type &&
          (g.mediaType ?? null) === (goal.mediaType ?? null) &&
          (g.language ?? null) === (goal.language ?? null) &&
          (g.cadence || 'daily') === (goal.cadence || 'daily') &&
          g.isActive
      );
      if (existingGoal) {
        validationErrors.duplicate = `You already have an active ${goalTypeConfig[goal.type as keyof typeof goalTypeConfig].label.toLowerCase()} goal`;
      }
    }

    return validationErrors;
  };

  const validateLongTermGoal = (goal: {
    type: string;
    totalTarget: number;
    targetDate: string | Date;
    startDate: string | Date;
  }) => {
    const validationErrors: Record<string, string> = {};

    if (goal.totalTarget <= 0) {
      validationErrors.totalTarget = 'Total target must be greater than 0';
    }

    const targetDate = goalInputDate(goal.targetDate);
    const startDate = goalInputDate(goal.startDate);
    const today = goalDateKey(new Date(), timeZone);

    if (!parseDateValue(targetDate) || targetDate < today) {
      validationErrors.targetDate = 'Target date must be today or later';
    }

    if (!parseDateValue(startDate) || startDate > targetDate) {
      validationErrors.startDate = 'Start date must be on or before target date';
    }

    // Validate reasonable targets
    if (goal.type === 'chars' && goal.totalTarget > 10000000) {
      validationErrors.totalTarget = 'Character target seems unreasonably high (max: 10M)';
    }

    if (goal.type === 'time' && goal.totalTarget > 525600) {
      validationErrors.totalTarget = 'Time target seems unreasonably high (max: 1 year)';
    }

    return validationErrors;
  };

  const handleCreateGoal = () => {
    if (goalDuration !== 'long-term') {
      const recurringGoal = { ...newGoal, cadence: goalDuration };
      const validationErrors = validateGoal(recurringGoal);
      setErrors(validationErrors);

      if (Object.keys(validationErrors).length > 0) {
        if (validationErrors.duplicate) {
          toast.error(validationErrors.duplicate);
        }
        return;
      }

      createGoal(recurringGoal);
    } else {
      // Handle long-term goal creation
      const validationErrors = validateLongTermGoal(newLongTermGoal);
      setErrors(validationErrors);

      if (Object.keys(validationErrors).length > 0) {
        return;
      }

      createLongGoal(newLongTermGoal);
    }
  };

  const handleUpdateGoal = (goalId: string) => {
    if (editGoal.target !== undefined && editGoal.type) {
      const validationErrors = validateGoal(
        {
          type: editGoal.type,
          target: editGoal.target
        },
        true
      );
      setErrors(validationErrors);

      if (Object.keys(validationErrors).length > 0) {
        return;
      }
    }

    updateGoal({ goalId, goal: editGoal });
  };

  const startEdit = (goal: IDailyGoal) => {
    setEditingGoal(goal._id!);
    setEditGoal({
      type: goal.type,
      mediaType: goal.mediaType ?? null,
      language: goal.language ?? null,
      cadence: goal.cadence || 'daily',
      target: goal.target,
      isActive: goal.isActive
    });
  };

  const cancelEdit = () => {
    setEditingGoal(null);
    setEditGoal({});
  };

  const formatProgress = (value: number, type: IDailyGoal['type']) => {
    if (type === 'chars') {
      return value.toLocaleString();
    }
    return value.toString();
  };

  if (!isOpen) return null;

  const handleRequestDeleteGoal = (goal: IDailyGoal) => {
    setDailyGoalToDelete(goal);
  };

  const handleConfirmDeleteGoal = () => {
    if (!dailyGoalToDelete?._id) return;
    deleteGoal(dailyGoalToDelete._id);
    setDailyGoalToDelete(null);
  };

  return (
    <dialog className="modal modal-bottom sm:modal-middle modal-open">
      <div className="modal-box w-11/12 max-w-4xl">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold">Manage Goals</h2>
          <button onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold">Create New Goal</h3>
            <button
              onClick={() => setIsCreating(!isCreating)}
              className="btn btn-primary btn-sm"
            >
              <Plus className="w-4 h-4" />
              {isCreating ? 'Cancel' : 'Add Goal'}
            </button>
          </div>

          {isCreating && (
            <div className="card surface-muted">
              <div className="card-body p-4">
                <Field label="Goal Duration" className="mb-4">
                  <DropdownSelect
                    className="select w-full"
                    value={goalDuration}
                    onChange={(e) => {
                      setGoalDuration(
                        e.target.value as 'daily' | 'weekly' | 'long-term'
                      );
                      setErrors({});
                    }}
                  >
                    <option value="daily">Daily Goal</option>
                    <option value="weekly">Weekly Goal</option>
                    <option value="long-term">Custom Period Goal</option>
                  </DropdownSelect>
                </Field>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Field label="Goal Type">
                    <DropdownSelect
                      className="select w-full"
                      value={
                        goalDuration !== 'long-term'
                          ? newGoal.type
                          : newLongTermGoal.type
                      }
                      onChange={(e) => {
                        const type = e.target.value as GoalType;
                        if (goalDuration !== 'long-term') {
                          setNewGoal({
                            ...newGoal,
                            type,
                            mediaType: keptMediaType(type, newGoal.mediaType),
                            target: targetFor(type, newGoal.target, 1)
                          });
                        } else {
                          setNewLongTermGoal({
                            ...newLongTermGoal,
                            type,
                            mediaType: keptMediaType(
                              type,
                              newLongTermGoal.mediaType
                            ),
                            totalTarget: targetFor(
                              type,
                              newLongTermGoal.totalTarget,
                              12
                            )
                          });
                        }
                        setErrors({});
                      }}
                    >
                      {Object.entries(goalTypeConfig).map(([key, config]) => (
                        <option key={key} value={key}>
                          {config.label}
                        </option>
                      ))}
                    </DropdownSelect>
                  </Field>
                  <Field label="Media Type">
                    <DropdownSelect
                      className="select w-full"
                      value={
                        (goalDuration === 'long-term'
                          ? newLongTermGoal.mediaType
                          : newGoal.mediaType) ?? ''
                      }
                      onChange={(e) => {
                        const mediaType = (e.target.value ||
                          null) as IDailyGoal['mediaType'];
                        if (goalDuration === 'long-term') {
                          setNewLongTermGoal({ ...newLongTermGoal, mediaType });
                        } else {
                          setNewGoal({ ...newGoal, mediaType });
                        }
                        setErrors({});
                      }}
                    >
                      <option value="">All Media Types</option>
                      {mediaTypesForGoal(
                        goalDuration === 'long-term'
                          ? newLongTermGoal.type
                          : newGoal.type
                      ).map((mediaType) => (
                        <option key={mediaType} value={mediaType}>
                          {MEDIA_TYPE_LABELS[mediaType]}
                        </option>
                      ))}
                    </DropdownSelect>
                  </Field>
                  <GoalLanguageSelect
                    value={
                      goalDuration === 'long-term'
                        ? newLongTermGoal.language
                        : newGoal.language
                    }
                    onChange={(language) => {
                      if (goalDuration === 'long-term') {
                        setNewLongTermGoal({ ...newLongTermGoal, language });
                      } else {
                        setNewGoal({ ...newGoal, language });
                      }
                      setErrors({});
                    }}
                  />
                  <Field
                    label={
                      goalDuration !== 'long-term'
                        ? (goalDuration === 'weekly' ? 'Weekly Target' : 'Daily Target')
                        : 'Total Target'
                    }
                  >
                    <input
                      type="number"
                      min="1"
                      className={`input w-full ${
                        (goalDuration !== 'long-term' && errors.target) ||
                        (goalDuration === 'long-term' && errors.totalTarget)
                          ? 'input-error'
                          : ''
                      }`}
                      value={
                        goalDuration !== 'long-term'
                          ? newGoal.target
                          : newLongTermGoal.totalTarget
                      }
                      onChange={(e) => {
                        if (goalDuration !== 'long-term') {
                          setNewGoal({
                            ...newGoal,
                            target: Number(e.target.value)
                          });
                        } else {
                          setNewLongTermGoal({
                            ...newLongTermGoal,
                            totalTarget: Number(e.target.value)
                          });
                        }
                        setErrors({});
                      }}
                      placeholder="Enter target value"
                    />
                    {((goalDuration !== 'long-term' && errors.target) ||
                      (goalDuration === 'long-term' && errors.totalTarget)) && (
                      <label className="label">
                        <span className="text-error flex items-center gap-1">
                          <Clock12 className="w-4 h-4" />
                          {goalDuration !== 'long-term'
                            ? errors.target
                            : errors.totalTarget}
                        </span>
                      </label>
                    )}
                  </Field>

                  {goalDuration === 'long-term' && (
                    <Field label="Display Progress">
                      <DropdownSelect
                        className="select w-full"
                        value={newLongTermGoal.displayTimeframe}
                        onChange={(e) => {
                          setNewLongTermGoal({
                            ...newLongTermGoal,
                            displayTimeframe: e.target
                              .value as ILongTermGoal['displayTimeframe']
                          });
                          setErrors({});
                        }}
                      >
                        <option value="daily">
                          Daily Progress
                        </option>
                        <option value="weekly">
                          Weekly Progress
                        </option>
                        <option value="monthly">
                          Monthly Progress
                        </option>
                      </DropdownSelect>
                    </Field>
                  )}
                </div>

                {goalDuration === 'long-term' && (
                  <div className="space-y-4 mt-4">
                    <GoalPeriodPresets
                      timeZone={timeZone}
                      onSelect={(period) => {
                        setNewLongTermGoal({ ...newLongTermGoal, ...period });
                        setErrors({});
                      }}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Start Date">
                        <DatePickerInput
                          className={errors.startDate ? 'input-error' : ''}
                          value={
                            typeof newLongTermGoal.startDate === 'string'
                              ? newLongTermGoal.startDate
                              : new Date(newLongTermGoal.startDate)
                                  .toISOString()
                                  .split('T')[0]
                          }
                          onChange={(startDate) => {
                            setNewLongTermGoal({
                              ...newLongTermGoal,
                              startDate
                            });
                            setErrors({});
                          }}
                        />
                        {errors.startDate && (
                          <div className="label">
                            <span className="text-error">
                              {errors.startDate}
                            </span>
                          </div>
                        )}
                      </Field>

                      <Field label="Target Date">
                        <DatePickerInput
                          className={errors.targetDate ? 'input-error' : ''}
                          value={
                            typeof newLongTermGoal.targetDate === 'string'
                              ? newLongTermGoal.targetDate
                              : new Date(newLongTermGoal.targetDate)
                                  .toISOString()
                                  .split('T')[0]
                          }
                          onChange={(targetDate) => {
                            setNewLongTermGoal({
                              ...newLongTermGoal,
                              targetDate
                            });
                            setErrors({});
                          }}
                        />
                        {errors.targetDate && (
                          <div className="label">
                            <span className="text-error">
                              {errors.targetDate}
                            </span>
                          </div>
                        )}
                      </Field>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 mt-4">
                  <div className="flex items-end">
                    <button
                      onClick={handleCreateGoal}
                      disabled={
                        (goalDuration !== 'long-term'
                          ? isCreatingGoal
                          : isCreatingLongGoal) ||
                        Object.keys(errors).length > 0
                      }
                      className="btn btn-primary w-full"
                    >
                      {(
                        goalDuration !== 'long-term'
                          ? isCreatingGoal
                          : isCreatingLongGoal
                      ) ? (
                        <>
                          <Spinner size="sm" />
                          Creating...
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          {`Create ${goalDuration !== 'long-term' ? (goalDuration === 'weekly' ? 'Weekly' : 'Daily') : 'Custom Period'} Goal`}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Your Goals</h3>
          {goals.length === 0 ? (
            <div className="alert alert-info">
              <BookOpen className="w-6 h-6" />
              <span>No daily goals set. Create your first goal to start tracking your progress!</span>
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {goals.map((goal) => {
                const config = goalTypeConfig[goal.type];
                const Icon = config.icon;
                const isEditing = editingGoal === goal._id;

                return (
                  <div
                    key={goal._id}
                    className={`card bg-base-200 shadow-sm ${
                      !goal.isActive ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="card-body p-4">
                      {isEditing ? (
                        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 items-start">
                          <div>
                            <DropdownSelect
                              className="select select-sm w-full"
                              value={editGoal.type || goal.type}
                              onChange={(e) => {
                                const type = e.target.value as GoalType;
                                setEditGoal({
                                  ...editGoal,
                                  type,
                                  mediaType: keptMediaType(
                                    type,
                                    editGoal.mediaType
                                  ),
                                  target: targetFor(
                                    type,
                                    editGoal.target || goal.target,
                                    1
                                  )
                                });
                                setErrors({});
                              }}
                            >
                              {Object.entries(goalTypeConfig).map(
                                ([key, config]) => (
                                  <option key={key} value={key}>
                                    {config.label}
                                  </option>
                                )
                              )}
                            </DropdownSelect>
                          </div>
                          <DropdownSelect
                            aria-label="Media Type"
                            className="select select-sm w-full"
                            value={editGoal.mediaType ?? ''}
                            onChange={(e) => {
                              setEditGoal({
                                ...editGoal,
                                mediaType: (e.target.value ||
                                  null) as IDailyGoal['mediaType']
                              });
                              setErrors({});
                            }}
                          >
                            <option value="">
                              All Media Types
                            </option>
                            {mediaTypesForGoal(editGoal.type || goal.type).map((mediaType) => (
                              <option key={mediaType} value={mediaType}>
                                {MEDIA_TYPE_LABELS[mediaType]}
                              </option>
                            ))}
                          </DropdownSelect>
                          <GoalLanguageSelect
                            compact
                            value={editGoal.language}
                            onChange={(language) => {
                              setEditGoal({ ...editGoal, language });
                              setErrors({});
                            }}
                          />
                          <div>
                            <DropdownSelect
                              className="select select-sm w-full"
                              value={
                                editGoal.cadence || goal.cadence || 'daily'
                              }
                              onChange={(e) =>
                                setEditGoal({
                                  ...editGoal,
                                  cadence: e.target.value as 'daily' | 'weekly'
                                })
                              }
                            >
                              <option value="daily">Daily</option>
                              <option value="weekly">
                                Weekly
                              </option>
                            </DropdownSelect>
                          </div>
                          <div>
                            <input
                              type="number"
                              min="1"
                              className={`input input-sm w-full ${
                                errors.target ? 'input-error' : ''
                              }`}
                              value={editGoal.target || goal.target}
                              onChange={(e) => {
                                setEditGoal({
                                  ...editGoal,
                                  target: Number(e.target.value)
                                });
                                setErrors({});
                              }}
                            />
                            {errors.target && (
                              <div className="text-xs text-error mt-1 flex items-center gap-1">
                                <Clock12 className="w-4 h-4" />
                                {errors.target}
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="label cursor-pointer justify-start gap-2">
                              <input
                                type="checkbox"
                                className="checkbox checkbox-sm"
                                checked={editGoal.isActive ?? goal.isActive}
                                onChange={(e) =>
                                  setEditGoal({
                                    ...editGoal,
                                    isActive: e.target.checked
                                  })
                                }
                              />
                              <span>Active</span>
                            </label>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleUpdateGoal(goal._id!)}
                              disabled={
                                isUpdatingGoal || Object.keys(errors).length > 0
                              }
                              className="btn btn-primary btn-sm"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                            <button
                              onClick={cancelEdit}
                              className="btn btn-ghost btn-sm"
                              disabled={isUpdatingGoal}
                            >
                              <CircleX className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-3">
                            <Icon className={`w-6 h-6 ${config.color}`} />
                            <div>
                              <h4 className="font-semibold">
                                {config.label} ·{' '}
                                {(goal.cadence || 'daily') === 'weekly' ? 'Weekly' : 'Daily'}
                              </h4>
                              <p className="text-xs text-base-content/70">
                                {goal.mediaType
                                  ? MEDIA_TYPE_LABELS[goal.mediaType]
                                  : 'All Media Types'}
                                {goal.language &&
                                  ` · ${languageName(goal.language)}`}
                              </p>
                              <p className="text-sm text-base-content/70">
                                {`Target: ${formatProgress(goal.target, goal.type)} ${goalUnit(goal.type, goal.target)}`}
                                {!goal.isActive && ' (Inactive)'}
                              </p>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => startEdit(goal)}
                              className="btn btn-ghost btn-sm"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleRequestDeleteGoal(goal)}
                              disabled={isDeletingGoal}
                              className="btn btn-ghost btn-sm text-error hover:bg-error/10"
                            >
                              <Trash className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-action">
          <button onClick={onClose} className="btn">
            Close
          </button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button onClick={onClose}>close</button>
      </form>

      {dailyGoalToDelete && (
        <dialog className="modal modal-bottom sm:modal-middle modal-open">
          <div className="modal-box max-w-md">
            <h3 className="font-bold text-lg mb-2">
              Delete daily goal?
            </h3>
            <p className="text-base-content/70 mb-4">
              {`This will remove your daily ${goalTypeConfig[dailyGoalToDelete.type].label.toLowerCase()} goal.`}
            </p>
            <div className="modal-action">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDailyGoalToDelete(null)}
                disabled={isDeletingGoal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-error"
                onClick={handleConfirmDeleteGoal}
                disabled={isDeletingGoal}
              >
                {isDeletingGoal ? (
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
          <form method="dialog" className="modal-backdrop">
            <button
              onClick={() => setDailyGoalToDelete(null)}
              disabled={isDeletingGoal}
            >
              close
            </button>
          </form>
        </dialog>
      )}
    </dialog>
  );
}

export default GoalsModal;
