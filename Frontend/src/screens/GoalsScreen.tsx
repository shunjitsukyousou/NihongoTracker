import { useOutletContext } from 'react-router-dom';
import { OutletProfileContextType } from '../types';
import ImmersionGoals from '../components/ImmersionGoals';
import ImmersionPlanner from '../components/ImmersionPlanner';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import StudyGoals from '../components/StudyGoals';
import StemGoals from '../stem/components/StemGoals';
import { useStudyScope } from '../store/studyScope';

function GoalsScreen() {
  const { username } = useOutletContext<OutletProfileContextType>();
  const scope = useStudyScope();

  return (
    <div className="min-h-screen bg-base-200">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-base-content mb-2">
                {username}'s Goals
              </h1>
              <p className="text-base-content/70">Set and track your goals</p>
            </div>
            <StudyScopeSwitch />
          </div>
        </div>

        <div className="mb-8 space-y-8">
          {scope === 'both' && <StudyGoals />}
          {scope !== 'languages' && <StemGoals title="STEM goals" />}
          {scope !== 'stem' && (
            <div>
              <ImmersionGoals username={username} />
              <ImmersionPlanner />
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default GoalsScreen;
