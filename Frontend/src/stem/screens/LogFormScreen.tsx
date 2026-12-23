import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { getSavedLevelsFn, type Levels } from '../../api/levelsApi';
import { addStemLogFn, getStemExercisesFn, getStemLogFn, updateStemLogFn } from '../../api/stemApi';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import DatePickerInput from '../../components/ui/DatePickerInput';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useTimezone } from '../../hooks/useTimezone';
import { stopSessionTimer } from '../../store/sessionTimer';
import { useNativeUnsavedChanges } from '../../native/NativeDirtyContext';
import { getApiErrorMessage } from '../../utils/apiError';
import { newOperationId } from '../../utils/operationId';
import { parseDateValue } from '../../utils/dateInput';
import { isMobileApp, isNativeApp } from '../../utils/nativeRuntime';
import { getDayKeyInTimezone, pickedDayToUtc } from '../../utils/timezone';
import ExerciseEditor from '../components/ExerciseEditor';
import ResourceFormModal from '../components/ResourceFormModal';
import SectionSelectModal from '../components/SectionSelectModal';
import StartTimerButton from '../components/StartTimerButton';
import TopicChips from '../components/TopicChips';
import TopicPicker from '../components/TopicPicker';
import { confirmDiscard } from '../timerActions';
import { useWaitingLogs } from '../useWaitingLogs';
import {
  adoptTopic,
  checkForm,
  deletedSections,
  emptyForm,
  followTime,
  formOfLog,
  hasErrors,
  inheritedTopics,
  isDone,
  logOfForm,
  mergeTimed,
  readRows,
  withNewKeys,
  changedParts,
  withResource,
  withSections,
  type FormErrors,
  type LogForm,
} from '../logForm';
import { celebrateStem } from '../celebrate';
import { formOfTimer, type ProblemTimer } from '../problemTimer';
import { logTitle } from '../logText';
import { stemKeys } from '../queryKeys';
import { useStemChange, useStemResource, useStemResources, useStemTopics } from '../queries';
import type { StemLog } from '../types';
import {
  getWaitingLogs,
  isWaitingId,
  editedLog,
  waitingLog,
  withWaitingExercises,
  type ListedLog,
  type WaitingLog,
} from '../waitingLogs';

const SECTION_BADGE = 'badge badge-soft h-auto min-w-0 max-w-full py-1 break-words whitespace-normal';
const NO_ERRORS: FormErrors = { rows: {} };

/** A new STEM log, or a saved one. `resource`, `section`, and `topic` in the address start a new one.
 * A paused problem timer fills a new one, and it stays until the log is saved. */
export default function LogFormScreen({ timer = null }: { timer?: ProblemTimer | null }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { timezone } = useTimezone();
  const resources = useStemResources();
  const topics = useStemTopics();
  const log = useQuery({
    queryKey: stemKeys.log(id ?? ''),
    queryFn: () => getStemLogFn(id!),
    enabled: Boolean(id),
    // The form starts from the saved log, so an old copy could undo a change.
    gcTime: 0,
    staleTime: 0,
  });
  const waitingId = id ? null : params.get('waiting');
  const waiting = useQuery({
    queryKey: stemKeys.waiting,
    queryFn: getWaitingLogs,
    gcTime: 0,
    staleTime: 0,
    enabled: isNativeApp(),
  });
  const timed = useStemResource(timer?.resourceId ?? '', Boolean(timer?.resourceId));
  // The user deleted the resource while the timer ran. Its problems can still be logged.
  const isGone = isAxiosError(timed.error) && timed.error.response?.status === 404;
  const failed = [resources, topics, log, ...(isGone ? [] : [timed])].find((query) => query.isError && !query.data);

  // The form starts with the last sections of the resource, and an old copy does not have the newest log.
  const isOld = Boolean(params.get('resource')) && !id && !timer && resources.isFetching && !resources.isFetchedAfterMount;

  const formOf = (state: ProblemTimer) =>
    formOfTimer(state, emptyForm(getDayKeyInTimezone(new Date(), timezone)), isGone ? null : (timed.data ?? null));

  let content;
  if (failed)
    content = (
      <QueryError
        error={failed.error}
        onRetry={() => void failed.refetch()}
        retrying={failed.isFetching}
      />
    );
  else if (!resources.data || isOld || !topics.data || (timer?.resourceId && !timed.data && !isGone) || (id && !log.isFetchedAfterMount) || (waitingId && !waiting.isFetchedAfterMount))
    content = <PageLoader />;
  else {
    let start: LogForm;
    const saved = waiting.data?.find((other) => other.id === waitingId) ?? null;
    if (timer) start = formOf(timer);
    else if (saved) start = withNewKeys(saved.form);
    else if (log.data) start = formOfLog(log.data, getDayKeyInTimezone(log.data.date, timezone));
    else {
      const resource = resources.data.find((other) => other._id === params.get('resource')) ?? null;
      const section = params.get('section');
      const topic = params.get('topic');
      start = withResource(emptyForm(getDayKeyInTimezone(new Date(), timezone)), resource);
      if (resource && section) start.sections = [section];
      if (topic && topics.tree.get(topic)) start.topics = [topic];
    }
    content = (
      <LogFormFields key={id ?? waitingId ?? 'new'} start={start} log={log.data ?? null} waiting={saved} timer={timer} formOf={formOf} />
    );
  }
  return (
    <div className={isMobileApp() ? undefined : 'min-h-screen bg-base-200 pt-20'}>
      <div
        className={
          isMobileApp() ? 'container mx-auto px-4' : 'container mx-auto max-w-4xl px-4 py-8'
        }
      >
        {content}
      </div>
    </div>
  );
}

function LogFormFields({
  start: firstStart,
  log: savedLog,
  waiting: savedWaiting,
  timer,
  formOf,
}: {
  start: LogForm;
  log: StemLog | null;
  /** A log that waits on the phone. A save replaces it. */
  waiting: (WaitingLog & { id: string }) | null;
  /** The problem timer of this form. A save ends it. */
  timer: ProblemTimer | null;
  formOf: (timer: ProblemTimer) => LogForm;
}) {
  const navigate = useNavigate();
  const { timezone } = useTimezone();
  // A later answer of the server must not change the form.
  const [start, setStart] = useState(firstStart);
  const [log] = useState(savedLog);
  const [ownForm, setForm] = useState(start);
  const [errors, setErrors] = useState(NO_ERRORS);
  const isTimed = timer !== null;
  const [seenTimer, setSeenTimer] = useState(timer);
  if (timer && seenTimer && timer !== seenTimer) {
    setSeenTimer(timer);
    // Another window, the bar, or the notification can press while this form is open.
    if (JSON.stringify(timer.events) !== JSON.stringify(seenTimer.events)) {
      const [before, after] = [formOf(seenTimer), formOf(timer)];
      setStart((current) => mergeTimed(current, before, after));
      setForm((current) => mergeTimed(current, before, after));
      setErrors(NO_ERRORS);
    }
  }
  const [dialog, setDialog] = useState<'sections' | 'resource' | null>(null);
  const [waiting] = useState(savedWaiting);
  const [operationId] = useState(() => waiting?.id ?? newOperationId());
  const formRef = useRef<HTMLFormElement>(null);
  const savedRef = useRef(false);
  const dirty = JSON.stringify(ownForm) !== JSON.stringify(start);
  const clearNativeDirty = useNativeUnsavedChanges(dirty);

  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const { resourceId } = ownForm;
  const resourceQuery = useStemResource(resourceId ?? '', Boolean(resourceId));
  const exerciseQuery = useQuery({
    queryKey: stemKeys.exercises({ resource: resourceId ?? '' }),
    queryFn: () => getStemExercisesFn({ resource: resourceId! }),
    enabled: Boolean(resourceId),
  });
  const waitingLogs = useWaitingLogs();
  // The page of a deleted resource is gone, but its logs stay.
  const isDeleted = Boolean(log?.resource?.deleted) && resourceId === log?.resourceId;
  const resource = (resourceId && resourceQuery.data) || null;
  const form = adoptTopic(ownForm, resource);
  const isReady = !resourceId || isDeleted || Boolean(resource && exerciseQuery.data);
  const loadError = !isReady && (resourceQuery.error ?? exerciseQuery.error);
  const data = { resource, exercises: withWaitingExercises(
      (resourceId && exerciseQuery.data) || [],
      waitingLogs.filter((other) => other.id !== operationId && other.view.resourceId === resourceId),
    ), tree, log };
  const views = readRows(form, data);

  const change = (update: (current: LogForm) => LogForm) => {
    setForm((current) => followTime(current, update(current)));
    setErrors(NO_ERRORS);
  };
  const set = (fields: Partial<LogForm>) => change((current) => ({ ...current, ...fields }));

  const levelsRef = useRef<Levels | null>(null);
  const save = useStemChange(
    async (): Promise<ListedLog> => {
      const day =
        form.date === start.date && (log || waiting)
          ? undefined
          : pickedDayToUtc(parseDateValue(form.date)!, timezone);
      const fields = logOfForm(form, views, data, day);
      if (log) {
        const view = editedLog(log, fields, form, views, data);
        return updateStemLogFn(log, changedParts(log, fields), logTitle(view, tree), view);
      }
      if (waiting) fields.date ??= waiting.log.date;
      // The levels before the log tell which ones went up.
      levelsRef.current = await getSavedLevelsFn().catch(() => null);
      return addStemLogFn(
        fields,
        operationId,
        isNativeApp() ? waitingLog(operationId, fields, form, views, data) : undefined,
        Boolean(waiting),
      );
    },
    {
      showsError: true,
      onSuccess: (saved) => {
        savedRef.current = true;
        clearNativeDirty();
        if (isWaitingId(saved._id) || saved.offlineStatus)
          toast.success('Saved on this phone. It goes to your computer when the phone reaches it.');
        else {
          toast.success(log ? 'Log saved' : 'STEM log added');
          if (!log) void celebrateStem(saved.xp, levelsRef.current, tree);
        }
        if (isTimed) {
          navigate('/stem/logs', { replace: true });
          void stopSessionTimer();
        } else if (window.history.state?.idx > 0) navigate(-1);
        else navigate('/stem/logs', { replace: true });
      },
    },
  );

  // Show the first error after React renders all of them.
  useEffect(() => {
    if (!hasErrors(errors)) return;
    const alert = formRef.current?.querySelector('[role="alert"]');
    const box = alert?.closest('li, fieldset, section');
    box?.scrollIntoView({ block: 'center' });
    box
      ?.querySelector<HTMLElement>('input:not([type="checkbox"]), textarea, button')
      ?.focus({ preventScroll: true });
  }, [errors]);

  const discard = async () => {
    if (!(await confirmDiscard())) return;
    savedRef.current = true;
    clearNativeDirty();
    navigate('/stem', { replace: true });
    void stopSessionTimer();
  };

  const submit = () => {
    if (!isReady || save.isPending) return;
    const found = checkForm(form, views, data);
    setErrors(found);
    if (!hasErrors(found)) save.mutate(undefined);
  };

  const inherited = isDeleted
    ? (log?.allTopics ?? []).filter(
        (id) =>
          !tree.below(id).some((below) => log?.allTopics.includes(below._id)) &&
          !form.topics.includes(id),
      )
    : inheritedTopics(form, resource).filter((id) => !form.topics.includes(id));
  const sections = resource?.sections ?? [];
  const chosenSections = sections.filter((section) => form.sections.includes(section._id));
  const lost = (isReady ? deletedSections(form, data) : []).map((id) => ({
    _id: id,
    name: `${log?.sectionNames[log.sections.indexOf(id)] ?? 'Section'} (deleted)`,
  }));
  const unit = resource?.length?.unit;
  const hasUnits = unit === 'lectures' || unit === 'videos' || Boolean(start.units);
  const hasPages = !hasUnits || Boolean(start.pageFrom || start.pageCount);

  return (
    <>
      <form
        ref={formRef}
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={(event) => {
          // Enter in a field must not save a log that is not complete.
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
            event.preventDefault();
        }}
      >
        {!isMobileApp() && (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
            onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/stem/logs'))}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>
            {log || waiting ? 'Edit STEM log' : 'New STEM log'}
          </h1>
          {isTimed ? (
            <Button appearance="ghost" variant="error" size="sm" onClick={() => void discard()}>
              <Trash2 className="h-4 w-4" />
              Discard session
            </Button>
          ) : (
            !log &&
            !waiting && (
              <StartTimerButton
                className={BTN.action}
                start={{ resourceId, sectionId: form.sections[0], topicId: form.topics[0] }}
              />
            )
          )}
        </div>

        <div className="surface p-4 sm:p-6">
          <Field label="Resource">
            <div className="flex min-w-0 gap-2">
              {isDeleted ? (
                <p className="flex-1 py-2 text-base">{log?.resource?.title} (deleted)</p>
              ) : (
                <div className="min-w-0 flex-1">
                  <DropdownSelect
                    aria-label="Resource"
                    className="w-full"
                    value={resourceId ?? ''}
                    onChange={(event) => {
                      const next =
                        resources.find((other) => other._id === event.target.value) ?? null;
                      if ((next?._id ?? null) !== resourceId)
                        change((current) => withResource(current, next, log ? start : undefined));
                    }}
                  >
                    <option value="">None</option>
                    {resources.map((other) => (
                      <option key={other._id} value={other._id}>
                        {other.title}
                      </option>
                    ))}
                  </DropdownSelect>
                </div>
              )}
              <Button onClick={() => setDialog('resource')}>
                <Plus className="h-4 w-4" />
                New
              </Button>
            </div>
          </Field>
          {loadError && (
            <QueryError
              error={loadError}
              onRetry={() => {
                void resourceQuery.refetch();
                void exerciseQuery.refetch();
              }}
            />
          )}
          {(sections.length > 0 || lost.length > 0) && (
            <Field label="Sections">
              <div className="flex flex-col items-start gap-2">
                {chosenSections.map((section) => (
                  <div key={section._id} className="flex max-w-full items-center gap-3">
                    <span className={SECTION_BADGE}>{section.name}</span>
                    <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        aria-label={`${section.name} is done`}
                        className="checkbox checkbox-sm checkbox-primary"
                        checked={isDone(form, section)}
                        onChange={(event) =>
                          set({ done: { ...form.done, [section._id]: event.target.checked } })
                        }
                      />
                      Done
                    </label>
                  </div>
                ))}
                {lost.map((section) => (
                  <span key={section._id} className={SECTION_BADGE}>
                    {section.name}
                  </span>
                ))}
                <Button size="sm" onClick={() => setDialog('sections')}>
                  {chosenSections.length ? 'Change' : 'Select sections'}
                </Button>
              </div>
            </Field>
          )}
          <Field label="Topics" error={errors.topics}>
            <div className="space-y-2">
              {inherited.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-base-content/70">From the resource:</span>
                  <TopicChips tree={tree} topics={inherited} />
                </div>
              )}
              <TopicPicker topics={form.topics} onChange={(topics) => set({ topics })} />
            </div>
          </Field>
          <div className="grid gap-x-6 sm:grid-cols-2">
            <Field label="Time" error={errors.time}>
              <div className="flex items-center gap-2 text-sm">
                <input
                  inputMode="numeric"
                  aria-label="Hours"
                  className="input w-20 focus:input-primary"
                  value={form.hours}
                  onChange={(event) => set({ hours: event.target.value })}
                />
                h
                <input
                  inputMode="numeric"
                  aria-label="Minutes"
                  className="input w-20 focus:input-primary"
                  value={form.minutes}
                  onChange={(event) => set({ minutes: event.target.value })}
                />
                min
              </div>
            </Field>
            <Field label="Date" error={errors.date}>
              {(fieldId) => (
                <DatePickerInput
                  id={fieldId}
                  ariaLabel="Date"
                  required
                  value={form.date}
                  onChange={(date) => set({ date })}
                />
              )}
            </Field>
            {hasPages && (
              <Field label="Pages" error={errors.pages}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <DropdownSelect
                    aria-label="Kind of pages"
                    value={form.pageKind}
                    onChange={(event) =>
                      set({ pageKind: event.target.value as LogForm['pageKind'] })
                    }
                  >
                    <option value="range">Range</option>
                    <option value="count">Count</option>
                  </DropdownSelect>
                  {form.pageKind === 'range' ? (
                    <>
                      <input
                        inputMode="numeric"
                        aria-label="First page"
                        className="input w-20 focus:input-primary"
                        value={form.pageFrom}
                        onChange={(event) => set({ pageFrom: event.target.value })}
                      />
                      to
                      <input
                        inputMode="numeric"
                        aria-label="Last page"
                        className="input w-20 focus:input-primary"
                        value={form.pageTo}
                        onChange={(event) => set({ pageTo: event.target.value })}
                      />
                    </>
                  ) : (
                    <input
                      inputMode="numeric"
                      aria-label="Number of pages"
                      className="input w-24 focus:input-primary"
                      value={form.pageCount}
                      onChange={(event) => set({ pageCount: event.target.value })}
                    />
                  )}
                </div>
              </Field>
            )}
            {hasUnits && (
              <Field label={unit === 'videos' ? 'Videos' : 'Lectures'} error={errors.units}>
                {(fieldId) => (
                  <input
                    id={fieldId}
                    inputMode="numeric"
                    className="input w-24 focus:input-primary"
                    value={form.units}
                    onChange={(event) => set({ units: event.target.value })}
                  />
                )}
              </Field>
            )}
          </div>
        </div>

        <section className="surface space-y-3 p-4 sm:p-6" aria-labelledby="stem-log-exercises">
          <h2 id="stem-log-exercises" className="text-lg font-semibold">
            Exercises
          </h2>
          {errors.exercises && <p className="text-sm text-error">{errors.exercises}</p>}
          {isReady ? (
            <ExerciseEditor
              form={form}
              views={views}
              data={data}
              errors={errors}
              onChange={change}
            />
          ) : (
            !loadError && <PageLoader />
          )}
        </section>

        <div className="surface p-4 sm:p-6">
          <Field label="Note">
            {(fieldId) => (
              <textarea
                id={fieldId}
                rows={3}
                className="textarea w-full focus:textarea-primary"
                value={form.note}
                onChange={(event) => set({ note: event.target.value })}
              />
            )}
          </Field>
        </div>

        <div className="native-log-submit">
          <div className={isMobileApp() ? 'space-y-2 px-4 py-3' : 'flex flex-col items-end gap-2'}>
            {save.error && (
              <div role="alert" className="text-sm text-error">
                {getApiErrorMessage(save.error)}
              </div>
            )}
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className={isMobileApp() ? 'w-full' : ''}
              loading={save.isPending}
            >
              Save log
            </Button>
          </div>
        </div>
      </form>
      {/* The dialogs are outside the form, because a form cannot contain another form. */}
      <UnsavedChangesGuard dirty={dirty} bypassRef={savedRef} />
      {dialog === 'sections' && (
        <SectionSelectModal
          sections={sections}
          selected={form.sections}
          onSelect={(ids) => {
            change((current) => withSections(current, ids, resource));
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'resource' && (
        <ResourceFormModal
          onClose={() => setDialog(null)}
          onSaved={(newId) => {
            change((current) => withResource(current, { _id: newId, lastSections: null }));
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
