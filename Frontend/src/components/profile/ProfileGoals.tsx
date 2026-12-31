import { Link } from 'react-router-dom';
import { useGoalSources } from '../../hooks/useGoalSources';
import { goalsOf } from '../../utils/homeGoals';
import GoalLine from '../GoalLine';
import SideCard, { SIDE_LINK } from './SideCard';

/** The goals of today and of this week, for the languages and STEM. */
export default function ProfileGoals({ username }: { username: string }) {
  const { sources, isLoading } = useGoalSources('both');
  const periods = [
    { title: 'Today', goals: goalsOf('daily', sources) },
    { title: 'This week', goals: goalsOf('weekly', sources) },
  ].filter(({ goals }) => goals.length > 0);
  const page = `/user/${username}/goals`;
  return (
    <SideCard
      title="Goals"
      action={
        <Link to={page} className={SIDE_LINK}>
          All goals
        </Link>
      }
    >
      {periods.map(({ title, goals }) => (
        <div key={title} className="space-y-3 not-first:mt-5">
          <h3 className="text-sm text-base-content/70">{title}</h3>
          <ul className="space-y-3">
            {goals.map((goal) => (
              <GoalLine key={goal.id} goal={goal} />
            ))}
          </ul>
        </div>
      ))}
      {!periods.length &&
        (isLoading ? <div className="skeleton h-20 rounded-box" /> : <p className="text-sm text-base-content/70">No goals for today or this week</p>)}
    </SideCard>
  );
}
