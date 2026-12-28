import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import PersonalRecords from '../components/stats/PersonalRecords';
import StudyTimeChart from '../components/StudyTimeChart';
import { BTN } from '../components/ui/buttons';
import { PageLoader } from '../components/ui/Spinner';
import StemStats from '../stem/components/StemStats';
import { useStudyScope } from '../store/studyScope';
import { KEEP_SCROLL } from '../utils/keepScroll';

const StatsScreen = lazy(() => import('./StatsScreen'));

/** The statistics page of the profile for languages, STEM, or both. */
export default function StudyStatsScreen() {
  const [params, setParams] = useSearchParams();
  const chosenScope = useStudyScope();
  // Only the languages have titles.
  const hasTitles = params.has('titles');
  const scope = hasTitles ? 'languages' : chosenScope;
  const side = scope === 'both' ? (params.get('side') === 'stem' ? 'stem' : 'languages') : scope;
  const showSide = (next: 'languages' | 'stem') =>
    setParams(
      (current) => {
        const changed = new URLSearchParams(current);
        if (next === 'stem') changed.set('side', next);
        else changed.delete('side');
        return changed;
      },
      KEEP_SCROLL,
    );
  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Statistics</h1>
        {!hasTitles && <StudyScopeSwitch />}
      </div>
      {scope === 'both' && (
        <>
          <StudyTimeChart />
          <PersonalRecords side="both" />
          <div className="join" role="group" aria-label="Statistics of">
            {(['languages', 'stem'] as const).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={side === name}
                className={side === name ? BTN.segmentActive : BTN.segment}
                onClick={() => showSide(name)}
              >
                {name === 'stem' ? 'STEM' : 'Languages'}
              </button>
            ))}
          </div>
        </>
      )}
      {/* With both, the chart above has the choice of the period for the whole page. */}
      {side === 'stem' ? (
        <StemStats hasPeriod={scope !== 'both'} />
      ) : (
        <Suspense fallback={<PageLoader />}>
          <StatsScreen hasChoices={scope !== 'both'} />
        </Suspense>
      )}
    </div>
  );
}
