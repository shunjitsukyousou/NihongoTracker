import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { StemLogFilter } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DatePickerInput from '../../components/ui/DatePickerInput';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useTimezone } from '../../hooks/useTimezone';
import { parseDateValue } from '../../utils/dateInput';
import { useStemResources, useStemTopics } from '../queries';
import { dayRange } from '../studyDays';
import { useAddressFilters } from '../useAddressFilters';
import StemLogList from './StemLogList';
import TopicFilter from './TopicFilter';

/** Waits for the end of the typing, so each letter does not make a request. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

const FILTERS = ['q', 'topic', 'resource', 'from', 'to'];

const isDay = (text: string | null): text is string =>
  Boolean(text && /^\d{4}-\d{2}-\d{2}$/.test(text) && parseDateValue(text));

/** The STEM logs with their filters, which stay in the address. */
export default function StemLogBrowser() {
  const { timezone } = useTimezone();
  const { params, set, clear: clearFilters } = useAddressFilters();
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const [datesOpen, setDatesOpen] = useState(false);

  const text = params.get('q') ?? '';
  const [topic, resource, from, to] = FILTERS.slice(1).map((name) =>
    params.get(name),
  );
  const words = useSettled(text.trim());
  const filter: StemLogFilter = {
    ...(resource ? { resource } : {}),
    ...(topic ? { topic } : {}),
    ...dayRange(isDay(from) ? from : '', isDay(to) ? to : '', timezone),
    ...(words ? { search: words } : {}),
  };
  const narrowed = [topic, resource, from, to].some(Boolean);

  const resourceFilter = (
    <DropdownSelect
      aria-label="Resource"
      className="max-w-56"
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
    <Button appearance="ghost" onClick={() => clearFilters(FILTERS)}>
      Clear filters
    </Button>
  );

  return (
    <div className="space-y-4">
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
        {resourceFilter}
        {topicFilter}
        <Button
          appearance={from || to ? 'solid' : 'outline'}
          variant={from || to ? 'primary' : 'default'}
          onClick={() => setDatesOpen(true)}
        >
          Dates
        </Button>
        {(narrowed || text) && clear}
      </div>

      <StemLogList
        filter={filter}
        selectable
        emptyText={narrowed || words ? 'No log matches these filters.' : 'No logs yet'}
      />

      {datesOpen && (
        <Modal
          open
          onClose={() => setDatesOpen(false)}
          title="Dates"
          actions={
            <>
              <Button variant="primary" onClick={() => setDatesOpen(false)}>
                Done
              </Button>
            </>
          }
        >
          <div className="grid gap-x-4 sm:grid-cols-2">{dates}</div>
        </Modal>
      )}
    </div>
  );
}
