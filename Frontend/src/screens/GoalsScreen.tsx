import { useOutletContext, useSearchParams } from 'react-router-dom';
import { OutletProfileContextType } from '../types';
import ImmersionGoals from '../components/ImmersionGoals';
import ImmersionPlanner from '../components/ImmersionPlanner';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import StudyGoals from '../components/StudyGoals';
import StatsTabs from '../components/stats/StatsTabs';
import WeekView from '../components/week/WeekView';
import StemGoals from '../stem/components/StemGoals';
import { useStudyScope } from '../store/studyScope';
import { KEEP_SCROLL } from '../utils/keepScroll';

const TABS = [
  { id: 'goals', label: 'Goals' },
  { id: 'week', label: 'Your week' },
] as const;

type Tab = (typeof TABS)[number]['id'];

function GoalsScreen() {
  const { username } = useOutletContext<OutletProfileContextType>();
  const scope = useStudyScope();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'week' ? 'week' : 'goals';

  return (
    <div className="min-h-screen bg-base-200">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-base-content mb-2">
                {username}'s Goals
              </h1>
              <p className="text-base-content/70">Set and track your goals</p>
            </div>
            {/* The week shows how all study is divided, so it always has both sides. */}
            {tab === 'goals' && <StudyScopeSwitch />}
          </div>
        </div>
        <StatsTabs
          tabs={TABS}
          tab={tab}
          label="Part of the goals"
          onChange={(next) => setParams(next === 'week' ? { tab: next } : {}, KEEP_SCROLL)}
        />

        {tab === 'week' ? (
          <div className="my-6">
            <WeekView />
          </div>
        ) : (
          <div className="my-6 space-y-8">
            {scope === 'both' && <StudyGoals />}
            {scope !== 'languages' && <StemGoals title="STEM goals" />}
            {scope !== 'stem' && (
              <div>
                <ImmersionGoals username={username} />
                <ImmersionPlanner />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default GoalsScreen;
