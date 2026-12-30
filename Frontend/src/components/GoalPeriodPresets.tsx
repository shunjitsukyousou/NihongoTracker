import { useState } from 'react';
import Field from './ui/Field';
import { useUserDataStore } from '../store/userData';
import {
  goalPeriodFromPreset,
  type GoalPeriod,
  type GoalPeriodPreset
} from '../utils/goalPeriod';
import { plural } from '../utils/plural';

interface GoalPeriodPresetsProps {
  timeZone: string;
  onSelect: (period: GoalPeriod) => void;
}

export default function GoalPeriodPresets({
  timeZone,
  onSelect
}: GoalPeriodPresetsProps) {
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const [days, setDays] = useState('7');
  const dayCount = Number(days);
  const validDays = /^\d+$/.test(days) && dayCount >= 1 && dayCount <= 3650;

  const selectPreset = (preset: GoalPeriodPreset) => {
    onSelect(goalPeriodFromPreset(preset, timeZone, weekStartsOn, dayCount));
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Quick periods</p>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        <button
          type="button"
          className="btn btn-outline btn-sm w-full"
          onClick={() => selectPreset('today')}
        >
          Today
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm w-full"
          onClick={() => selectPreset('thisWeek')}
        >
          This Week
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm w-full"
          onClick={() => selectPreset('thisMonth')}
        >
          This Month
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm w-full"
          onClick={() => selectPreset('thisYear')}
        >
          This Year
        </button>
      </div>
      <Field label="Days">
        {(id) => (
          <div className="join flex w-full">
            <input
              id={id}
              type="text"
              inputMode="numeric"
              className="input input-sm join-item w-24 shrink-0"
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm join-item min-w-0 flex-1"
              disabled={!validDays}
              onClick={() => selectPreset('nextDays')}
            >
              {`Next ${validDays ? dayCount : 7} ${plural(validDays ? dayCount : 7, 'day', 'days')}`}
            </button>
          </div>
        )}
      </Field>
    </div>
  );
}
