import type { DayRange, PeriodName } from '../utils/period';
import DatePickerInput from './ui/DatePickerInput';
import DropdownSelect from './ui/DropdownSelect';

const LABELS: Record<PeriodName, string> = {
  today: 'Today',
  week: 'This week',
  month: 'This month',
  year: 'This year',
  total: 'All time',
  custom: 'Custom',
};

interface PeriodPickerProps {
  period: PeriodName;
  /** The days of a custom period, also while the user types them. */
  range: DayRange;
  onChange: (period: PeriodName, range?: DayRange) => void;
}

/** Chooses the period of a statistics page. */
export default function PeriodPicker({ period, range, onChange }: PeriodPickerProps) {
  return (
    <>
      <DropdownSelect
        aria-label="Period"
        value={period}
        onChange={(event) => onChange(event.target.value as PeriodName)}
      >
        {Object.entries(LABELS).map(([name, label]) => (
          <option key={name} value={name}>
            {label}
          </option>
        ))}
      </DropdownSelect>
      {period === 'custom' && (
        <>
          <DatePickerInput
            ariaLabel="First day"
            placeholder="First day"
            value={range.from ?? ''}
            onChange={(from) => onChange('custom', { ...range, from })}
          />
          <DatePickerInput
            ariaLabel="Last day"
            placeholder="Last day"
            value={range.to ?? ''}
            onChange={(to) => onChange('custom', { ...range, to })}
          />
        </>
      )}
    </>
  );
}
