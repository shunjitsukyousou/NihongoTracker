import { useWeek } from '../../hooks/useWeek';
import Timetable from './Timetable';
import WeekChallenges from './WeekChallenges';
import WeekPicker from './WeekPicker';
import WeekSplit from './WeekSplit';

/** One week of the languages and STEM together, with what the owner wants from it. */
export default function WeekView() {
  const week = useWeek();
  return (
    <div className="space-y-6">
      <WeekPicker {...week} />
      {week.isCurrent && <WeekChallenges />}
      <WeekSplit week={week} />
      <Timetable week={week} />
    </div>
  );
}
