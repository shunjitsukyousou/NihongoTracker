import type { DayRange, PeriodName } from '../utils/period';
import DatePickerInput from './ui/DatePickerInput';
import { BTN } from './ui/buttons';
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
  /** Shows all periods beside each other. A narrow window keeps the list. */
  asButtons?: boolean;
}

/** Chooses the period of a statistics page. */
export default function PeriodPicker({ period, range, onChange, asButtons = false }: PeriodPickerProps) {
  const names = Object.entries(LABELS) as [PeriodName, string][];
  return (
    <>
      {asButtons && (
        <div className="join hidden sm:inline-flex" role="group" aria-label="Period">
          {names.map(([name, label]) => (
            <button
              key={name}
              type="button"
              aria-pressed={period === name}
              className={period === name ? BTN.segmentActive : BTN.segment}
              onClick={() => onChange(name)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={asButtons ? 'sm:hidden' : ''}>
        <DropdownSelect
          aria-label="Period"
          value={period}
          onChange={(event) => onChange(event.target.value as PeriodName)}
        >
          {names.map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </DropdownSelect>
      </div>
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
