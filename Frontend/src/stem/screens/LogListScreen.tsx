import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListFilter, Pencil, Search } from 'lucide-react';
import type { StemLogFilter } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import DatePickerInput from '../../components/ui/DatePickerInput';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useTimezone } from '../../hooks/useTimezone';
import { isMobileApp } from '../../utils/nativeRuntime';
import { formatDateValue, parseDateValue } from '../../utils/dateInput';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import StemLogList from '../components/StemLogList';
import TopicFilter from '../components/TopicFilter';
import { useStemResources, useStemTopics } from '../queries';
import { useAddressFilters } from '../useAddressFilters';

/** The day after a `YYYY-MM-DD` day, because the range of the server stops before its end. */
function nextDay(day: string) {
  const date = parseDateValue(day)!;
  return formatDateValue(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
}

/** Waits for the end of the typing, so each letter does not make a request. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

const isDay = (text: string | null): text is string =>
  Boolean(text && /^\d{4}-\d{2}-\d{2}$/.test(text) && parseDateValue(text));

export default function LogListScreen() {
  const { timezone } = useTimezone();
  const { params, set, setParams } = useAddressFilters();
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const phone = isMobileApp();

  const text = params.get('q') ?? '';
  const [topic, resource, from, to] = ['topic', 'resource', 'from', 'to'].map((name) =>
    params.get(name),
  );
  const words = useSettled(text.trim());
  // A missing filter has no key, because the words of the key decide if the phone saves the list.
  const filter: StemLogFilter = {
    ...(resource ? { resource } : {}),
    ...(topic ? { topic } : {}),
    ...(isDay(from) ? { from: zonedDayTimeToUtc(from, '00:00', timezone).toISOString() } : {}),
    ...(isDay(to) ? { to: zonedDayTimeToUtc(nextDay(to), '00:00', timezone).toISOString() } : {}),
    ...(words ? { search: words } : {}),
  };
  const narrowed = [topic, resource, from, to].some(Boolean);

  const resourceFilter = (
    <DropdownSelect
      aria-label="Resource"
      className={phone ? 'w-full min-w-0' : 'max-w-56'}
      value={resource ?? ''}
      onChange={(event) => set('resource', event.target.value || null)}
    >
      <option value="">All resources</option>
      {resources.map((other) => (
        <option key={other._id} value={other._id}>
          {other.title}
        </option>
      ))}
    </DropdownSelect>
  );
  const topicFilter = <TopicFilter topic={topic} tree={tree} onChange={(id) => set('topic', id)} />;
  const dates = (
    <>
      <Field label="From">
        {(id) => (
          <DatePickerInput
            id={id}
            ariaLabel="From"
            value={from ?? ''}
            onChange={(day) => set('from', day)}
          />
        )}
      </Field>
      <Field label="To">
        {(id) => (
          <DatePickerInput
            id={id}
            ariaLabel="To"
            value={to ?? ''}
            onChange={(day) => set('to', day)}
          />
        )}
      </Field>
    </>
  );
  const clear = (
    <Button appearance="ghost" onClick={() => setParams({}, { replace: true })}>
      Clear filters
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={phone ? 'sr-only' : 'text-3xl font-bold'}>Logs</h1>
        <Link to="/stem/log" className={BTN.primary}>
          <Pencil className="h-4 w-4" />
          New log
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="input min-w-48 flex-1 focus-within:input-primary">
          <Search className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            placeholder="Search logs"
            aria-label="Search logs"
            value={text}
            onChange={(event) => set('q', event.target.value)}
          />
        </label>
        {!phone && resourceFilter}
        {!phone && topicFilter}
        <Button
          appearance={(phone ? narrowed : from || to) ? 'solid' : 'outline'}
          variant={(phone ? narrowed : from || to) ? 'primary' : 'default'}
          shape={phone ? 'square' : undefined}
          aria-label={phone ? 'Filters' : undefined}
          onClick={() => setFiltersOpen(true)}
        >
          {phone ? <ListFilter className="h-5 w-5" /> : 'Dates'}
        </Button>
        {(narrowed || text) && !phone && clear}
      </div>

      <StemLogList
        filter={filter}
        selectable
        emptyText={narrowed || words ? 'No log matches these filters.' : 'No logs yet'}
      />

      {filtersOpen && (
        <Modal
          open
          onClose={() => setFiltersOpen(false)}
          title={phone ? 'Filters' : 'Dates'}
          actions={
            <>
              {phone && narrowed && clear}
              <Button variant="primary" onClick={() => setFiltersOpen(false)}>
                Done
              </Button>
            </>
          }
        >
          {phone && <Field label="Resource">{resourceFilter}</Field>}
          {phone && <Field label="Topic">{topicFilter}</Field>}
          <div className="grid gap-x-4 sm:grid-cols-2">{dates}</div>
        </Modal>
      )}
    </div>
  );
}
