import { useOutletContext } from 'react-router-dom';
import { OutletProfileContextType } from '../types';
import ImmersionGoals from '../components/ImmersionGoals';
import ImmersionPlanner from '../components/ImmersionPlanner';

function GoalsScreen() {
  const { username } = useOutletContext<OutletProfileContextType>();

  return (
    <div className="min-h-screen bg-base-200">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-base-content mb-2">
                {username}'s Goals
              </h1>
              <p className="text-base-content/70">Set and track your daily and custom period immersion goals</p>
            </div>
          </div>
        </div>

        <div className="mb-8">
          <ImmersionGoals username={username} />
          <ImmersionPlanner />
        </div>

      </div>
    </div>
  );
}

export default GoalsScreen;
