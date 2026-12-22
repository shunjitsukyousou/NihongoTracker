import { useEffect, useRef, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pencil } from 'lucide-react';
import { toast } from 'react-toastify';
import type { ILog, IUpdateLogRequest } from '../types';
import { updateLogsBulkFn } from '../api/trackerApi';
import { useTimezone } from '../hooks/useTimezone';
import { parseDateValue } from '../utils/dateInput';
import { zonedDayTimeToUtc } from '../utils/timezone';
import { LOG_TYPE_OPTIONS } from '../utils/logTypes';
import { getApiErrorMessage } from '../utils/apiError';
import DatePickerInput from './ui/DatePickerInput';
import DropdownSelect from './ui/DropdownSelect';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { languageName } from '../utils/immersionLanguages';
import Field from './ui/Field';
import TagSelector from './TagSelector';
import { isMobileApp } from '../utils/nativeRuntime';
import { haptic } from '../native/haptics';
import { plural } from '../utils/plural';

type EditableField = 'description' | 'type' | 'language' | 'date' | 'time' | 'episodes' | 'volume' | 'pages' | 'chars' | 'tags';
type BulkEditRequest = { ids: string[]; updates: IUpdateLogRequest };

export function BulkLogEditDialog({
  open,
  onClose,
  selectedIds,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  selectedIds: Set<string>;
  onUpdated: () => void;
}) {
  const languages = useImmersionLanguages();
  const { timezone } = useTimezone();
  const queryClient = useQueryClient();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const [pendingRequest, setPendingRequest] = useState<BulkEditRequest | null>(null);
  const [enabled, setEnabled] = useState<Set<EditableField>>(new Set());
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ILog['type']>('anime');
  const [date, setDate] = useState('');
  const [timeOfDay, setTimeOfDay] = useState('00:00');
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [episodes, setEpisodes] = useState('');
  const [volume, setVolume] = useState('');
  const [pages, setPages] = useState('');
  const [chars, setChars] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [language, setLanguage] = useState(languages[0]);

  useEffect(() => {
    if (!open) return;
    setEnabled(new Set());
    setDescription('');
    setDate('');
    setTimeOfDay('00:00');
    setHours('');
    setMinutes('');
    setEpisodes('');
    setVolume('');
    setPages('');
    setChars('');
    setTags([]);
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
  }, [open]);

  useEffect(() => {
    if (pendingRequest && confirmRef.current && !confirmRef.current.open) {
      confirmRef.current.showModal();
    }
  }, [pendingRequest]);

  const mutation = useMutation({
    mutationFn: ({ ids, updates }: BulkEditRequest) => updateLogsBulkFn(ids, updates),
    onSuccess: (result) => {
      void queryClient.invalidateQueries();
      toast.success(`Updated ${result.updatedCount} ${plural(result.updatedCount, 'log', 'logs')}`);
      setPendingRequest(null);
      onUpdated();
      onClose();
    },
    onError: (error) => {
      setPendingRequest(null);
      toast.error(getApiErrorMessage(error));
    },
  });

  const toggle = (field: EditableField) => {
    setEnabled((previous) => {
      const next = new Set(previous);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  };

  const applyField = (field: EditableField, label: string, control: ReactNode) => (
    <div className="surface-muted p-3">
      <label className="flex items-center gap-3 cursor-pointer font-medium">
        <input type="checkbox" className="checkbox checkbox-primary checkbox-sm" checked={enabled.has(field)} onChange={() => toggle(field)} />
        {label}
      </label>
      {enabled.has(field) && <div className="mt-3">{control}</div>}
    </div>
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enabled.size) {
      toast.error('Choose at least one field to update');
      return;
    }
    const updates: IUpdateLogRequest = {};
    if (enabled.has('description')) {
      if (!description.trim()) return void toast.error('Check the selected field values');
      updates.description = description;
    }
    if (enabled.has('type')) updates.type = type;
    if (enabled.has('language')) updates.language = language;
    if (enabled.has('date')) {
      if (!parseDateValue(date) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return void toast.error('Check the selected field values');
      }
      updates.date = zonedDayTimeToUtc(date, timeOfDay, timezone);
    }
    if (enabled.has('time')) {
      const hourValue = Number(hours || 0);
      const minuteValue = Number(minutes || 0);
      const total = hourValue * 60 + minuteValue;
      if (!Number.isInteger(hourValue) || hourValue < 0 || hourValue > 24 ||
        !Number.isInteger(minuteValue) || minuteValue < 0 || minuteValue > 59 ||
        total > 1440) {
        return void toast.error('Check the selected field values');
      }
      updates.time = total;
    }
    const numeric = { episodes, volume, pages, chars };
    const limits = { episodes: 1000, volume: 10000, pages: 10000, chars: 1000000 };
    for (const field of Object.keys(numeric) as Array<keyof typeof numeric>) {
      if (!enabled.has(field)) continue;
      const value = Number(numeric[field]);
      if (numeric[field] === '' || !Number.isInteger(value) || value < (field === 'volume' ? 1 : 0) || value > limits[field]) {
        return void toast.error('Check the selected field values');
      }
      updates[field] = value;
    }
    if (enabled.has('tags')) updates.tags = tags;
    const request = { ids: Array.from(selectedIds), updates };
    if (request.ids.length > 10) setPendingRequest(request);
    else mutation.mutate(request);
  };

  return open ? (
    <>
    <dialog ref={dialogRef} className="modal modal-bottom sm:modal-middle" onCancel={onClose}>
      <div className="modal-box max-w-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-bold">{`Edit ${selectedIds.size} ${plural(selectedIds.size, 'log', 'logs')}`}</h3>
        <p className="text-sm text-base-content/70 mt-1">Only checked fields will change. The same value will be applied to every selected log.</p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          {applyField('description', 'Description', <Field label="Description"><textarea className="textarea w-full" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>)}
          {applyField('type', 'Type', <Field label="Type"><select className="select w-full" value={type} onChange={(event) => setType(event.target.value as ILog['type'])}>{LOG_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>)}
          {languages.length > 1 && applyField('language', 'Language', <Field label="Language"><DropdownSelect className="select w-full" value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</DropdownSelect></Field>)}
          {applyField('date', 'Date', <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Field label="Date"><DatePickerInput value={date} onChange={setDate} ariaLabel="Date" /></Field><Field label="Time"><input type="time" className="input w-full" value={timeOfDay} onChange={(event) => setTimeOfDay(event.target.value)} /></Field></div>)}
          {applyField('time', 'Time Spent', <div className="grid grid-cols-2 gap-3"><Field label="Hours"><input type="number" min="0" max="24" className="input w-full" value={hours} onChange={(event) => setHours(event.target.value)} /></Field><Field label="Minutes"><input type="number" min="0" max="59" className="input w-full" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></Field></div>)}
          {([
            ['episodes', 'Episodes', episodes, setEpisodes],
            ['volume', 'Volume', volume, setVolume],
            ['pages', 'Pages', pages, setPages],
            ['chars', 'Characters', chars, setChars],
          ] as const).map(([field, label, value, setter]) => <div key={field}>{applyField(field, label, <Field label={label}><input type="number" min={field === 'volume' ? 1 : 0} className="input w-full" value={value} onChange={(event) => setter(event.target.value)} /></Field>)}</div>)}
          {applyField('tags', 'Tags', <TagSelector selectedTags={tags} onChange={setTags} label="Tags (optional)" />)}
          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={mutation.isPending}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={mutation.isPending || selectedIds.size === 0}>{mutation.isPending ? 'Updating...' : `Update ${selectedIds.size} ${plural(selectedIds.size, 'log', 'logs')}`}</button>
          </div>
        </form>
      </div>
      <form method="dialog" className="modal-backdrop"><button aria-label="Close modal" onClick={onClose}>close</button></form>
    </dialog>
    {pendingRequest && (
      <dialog
        ref={confirmRef}
        className="modal modal-bottom sm:modal-middle"
        aria-labelledby="bulk-log-confirm-title"
        aria-describedby="bulk-log-confirm-description"
        onCancel={(event) => {
          if (mutation.isPending) event.preventDefault();
          else setPendingRequest(null);
        }}
      >
        <div className="modal-box max-w-md">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-warning/15 p-3 text-warning shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="bulk-log-confirm-title" className="text-lg font-bold">
                {`Edit ${pendingRequest.ids.length} ${plural(pendingRequest.ids.length, 'log', 'logs')}?`}
              </h3>
              <p id="bulk-log-confirm-description" className="mt-2 text-sm text-base-content/70">
                {`You are about to apply these changes to ${pendingRequest.ids.length} ${plural(pendingRequest.ids.length, 'log', 'logs')}. Are you sure you want to continue?`}
              </p>
            </div>
          </div>
          <div className="modal-action">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={mutation.isPending}
              onClick={() => setPendingRequest(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-warning"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(pendingRequest)}
            >
              {mutation.isPending
                ? 'Updating...'
                : `Yes, edit ${pendingRequest.ids.length} ${plural(pendingRequest.ids.length, 'log', 'logs')}`}
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button
            aria-label="Close modal"
            disabled={mutation.isPending}
            onClick={() => setPendingRequest(null)}
          >
            close
          </button>
        </form>
      </dialog>
    )}
    </>
  ) : null;
}

export function BulkLogToolbar({
  shownIds,
  loadAllIds,
  selectedIds,
  setSelectedIds,
  scopeKey,
  title = 'Log selection',
  isSelecting = false,
}: {
  shownIds: string[];
  loadAllIds: () => Promise<string[]>;
  selectedIds: Set<string>;
  setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  scopeKey: string;
  title?: string;
  /** The user also selects logs of another kind. */
  isSelecting?: boolean;
}) {
  const [loadingAll, setLoadingAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const currentScope = useRef(scopeKey);

  useEffect(() => {
    currentScope.current = scopeKey;
    setSelectedIds(new Set());
  }, [scopeKey, setSelectedIds]);

  const selectAll = async () => {
    const requestedScope = currentScope.current;
    setLoadingAll(true);
    try {
      const ids = await loadAllIds();
      if (currentScope.current === requestedScope) setSelectedIds(new Set(ids));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setLoadingAll(false);
    }
  };

  return (
    <>
      {isMobileApp() && selectedIds.size === 0 && !isSelecting && (
        <p className="text-sm text-base-content/70">Hold a log to select it. Then tap other logs to add them.</p>
      )}
      {selectedIds.size > 0 && (
        <div className="surface-muted space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm text-base-content/70">
                {`${selectedIds.size} ${plural(selectedIds.size, 'log', 'logs')} selected`}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear selection
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!shownIds.length}
                onClick={() => setSelectedIds(new Set(shownIds))}
              >
                Select shown results
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={loadingAll}
                onClick={() => void selectAll()}
              >
                {loadingAll ? 'Selecting...' : 'Select all results'}
              </button>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setEditing(true)}
            >
              <Pencil className="w-4 h-4" />
              Edit selection
            </button>
          </div>
        </div>
      )}
      <BulkLogEditDialog open={editing} onClose={() => setEditing(false)} selectedIds={selectedIds} onUpdated={() => setSelectedIds(new Set())} />
    </>
  );
}

export function SelectableLogRow({
  ids,
  selectedIds,
  setSelectedIds,
  isSelecting = false,
  children,
}: {
  ids: string[];
  selectedIds: Set<string>;
  setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  /** The user also selects other logs of the list, so a tap selects this one too. */
  isSelecting?: boolean;
  children: ReactNode;
}) {
  const selected = ids.every((id) => selectedIds.has(id));
  const mobile = isMobileApp();
  const selectionMode = isSelecting || selectedIds.size > 0;
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);
  const cancelPress = () => {
    if (pressTimer.current !== null) clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressStart.current = null;
  };
  useEffect(() => () => {
    if (pressTimer.current !== null) clearTimeout(pressTimer.current);
  }, []);
  const toggleSelected = () => setSelectedIds((previous) => {
    const next = new Set(previous);
    const allSelected = ids.every((id) => previous.has(id));
    ids.forEach((id) => allSelected ? next.delete(id) : next.add(id));
    return next;
  });
  const isControl = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest('button, input, textarea, select, dialog, [role="button"], [role="combobox"], [role="menu"]'));

  if (mobile) return (
    <div
      className={selected
        ? 'native-selectable-log min-w-0 select-none rounded-box ring-2 ring-primary'
        : 'native-selectable-log min-w-0 select-none rounded-box'}
      role="checkbox"
      aria-label="Select log"
      aria-checked={selected ? true : ids.some((id) => selectedIds.has(id)) ? 'mixed' : false}
      tabIndex={0}
      onPointerDownCapture={(event) => {
        cancelPress();
        held.current = false;
        if (!event.isPrimary || event.button !== 0 || isControl(event.target)) return;
        pressStart.current = { x: event.clientX, y: event.clientY };
        pressTimer.current = setTimeout(() => {
          held.current = true;
          haptic('medium');
          toggleSelected();
          cancelPress();
        }, 500);
      }}
      onPointerMoveCapture={(event) => {
        if (pressStart.current && Math.hypot(event.clientX - pressStart.current.x, event.clientY - pressStart.current.y) > 10) cancelPress();
      }}
      onPointerUpCapture={cancelPress}
      onPointerCancelCapture={() => { cancelPress(); held.current = false; }}
      onContextMenu={(event) => { if (!isControl(event.target)) event.preventDefault(); }}
      onClickCapture={(event) => {
        if (isControl(event.target)) return;
        if (held.current || selectionMode) {
          event.preventDefault();
          event.stopPropagation();
          if (!held.current) toggleSelected();
          held.current = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')) {
          event.preventDefault();
          toggleSelected();
        }
      }}
    >
      {children}
    </div>
  );
  return (
    <div className="flex items-start gap-2">
      <label className="pt-4 cursor-pointer">
        <input
          type="checkbox"
          className="checkbox checkbox-primary checkbox-sm"
          aria-label="Select log"
          checked={selected}
          onChange={toggleSelected}
        />
      </label>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
