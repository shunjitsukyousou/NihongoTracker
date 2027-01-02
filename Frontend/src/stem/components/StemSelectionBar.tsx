import { useState } from 'react';
import { CalendarDays, FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteStemLogsFn, updateStemLogsFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DatePickerInput from '../../components/ui/DatePickerInput';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useTimezone } from '../../hooks/useTimezone';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { parseDateValue } from '../../utils/dateInput';
import { plural } from '../../utils/plural';
import { momentOfMove } from '../../utils/logTimes';
import { getDayKeyInTimezone, shiftByDayStart } from '../../utils/timezone';
import { deleteLogsText } from '../logText';
import { useStemChange } from '../queries';
import type { LogsChange } from '../types';
import type { StemSelection } from '../useStemSelection';
import TopicSelectModal from './TopicSelectModal';

/** The changes for all selected logs. */
export default function StemSelectionBar({
  selection: { chosen: logs, selectShown: onSelectShown, clear: onClear },
  isMixed = false,
}: {
  selection: StemSelection;
  /** The list also has language logs, which have a selection of their own. */
  isMixed?: boolean;
}) {
  const { timezone, dayStartHour } = useTimezone();
  const [dialog, setDialog] = useState<'date' | 'topics' | null>(null);
  const [date, setDate] = useState(() => getDayKeyInTimezone(shiftByDayStart(new Date(), dayStartHour), timezone));
  const [dateError, setDateError] = useState<string>();
  const ids = logs.map((log) => log._id);
  const countText = `${logs.length} ${isMixed ? 'STEM ' : ''}${plural(logs.length, 'log', 'logs')}`;

  const update = useStemChange((updates: LogsChange) => updateStemLogsFn(ids, updates), {
    showsError: true,
    onSuccess: ({ updatedCount }) => {
      toast.success(`Updated ${updatedCount} ${plural(updatedCount, 'log', 'logs')}`);
      setDialog(null);
      onClear();
    },
  });
  const remove = useStemChange(() => deleteStemLogsFn(ids), { onSuccess: onClear });
  const open = (kind: 'date' | 'topics') => {
    update.reset();
    setDateError(undefined);
    setDialog(kind);
  };
  const askDelete = async () => {
    if (
      await confirmDialog(deleteLogsText(logs), {
        title: `Delete ${countText}?`,
        destructive: true,
      })
    )
      remove.mutate(undefined);
  };
  const saveDate = () => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? parseDateValue(date) : undefined;
    if (day) {
      const moment = momentOfMove(day, { timezone, dayStartHour });
      update.mutate({ ...moment, date: moment.date.toISOString() });
    } else setDateError('Enter a date such as 2026-12-31.');
  };
  const error = update.error ? getApiErrorMessage(update.error) : undefined;

  return (
    <div
      role="toolbar"
      aria-label={isMixed ? 'Selected STEM logs' : 'Selected logs'}
      className="surface-raised follow-site-header sticky top-[calc(var(--site-header-offset)+0.5rem)] z-20 flex flex-wrap items-center gap-2 p-3"
    >
      <span className="mr-auto px-1 text-sm font-medium">{countText} selected</span>
      <Button size="sm" onClick={() => open('date')}>
        <CalendarDays className="h-4 w-4" />
        Change date
      </Button>
      <Button size="sm" onClick={() => open('topics')}>
        <FolderPlus className="h-4 w-4" />
        Add topics
      </Button>
      <Button
        size="sm"
        variant="error"
        appearance="outline"
        loading={remove.isPending}
        onClick={() => void askDelete()}
      >
        <Trash2 className="h-4 w-4" />
        Delete
      </Button>
      <Button size="sm" appearance="ghost" onClick={onSelectShown}>
        Select shown
      </Button>
      <Button size="sm" appearance="ghost" onClick={onClear}>
        Clear
      </Button>
      {dialog === 'date' && (
        <Modal
          open
          onClose={() => setDialog(null)}
          title={`Change the date of ${countText}`}
          size="sm"
          actions={
            <>
              <Button appearance="ghost" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={update.isPending} onClick={saveDate}>
                Save
              </Button>
            </>
          }
        >
          <Field label="Date" error={dateError ?? error}>
            {(id) => <DatePickerInput id={id} ariaLabel="Date" value={date} onChange={setDate} />}
          </Field>
        </Modal>
      )}
      {dialog === 'topics' && (
        <TopicSelectModal
          title={`Add topics to ${countText}`}
          saveLabel="Add"
          saving={update.isPending}
          error={error}
          onSelect={(topics) =>
            topics.length ? update.mutate({ addTopics: topics }) : setDialog(null)
          }
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
