import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import StudyTimeChart from '../components/StudyTimeChart';
import { BTN } from '../components/ui/buttons';
import { PageLoader } from '../components/ui/Spinner';
import StemStats from '../stem/components/StemStats';
import { useStudyScope } from '../store/studyScope';
import { KEEP_SCROLL } from '../utils/keepScroll';

const StatsScreen = lazy(() => import('./StatsScreen'));

/** The statistics page of the profile for languages, STEM, or both. */
export default function StudyStatsScreen() {
  const scope = useStudyScope();
  const [params, setParams] = useSearchParams();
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
    <>
      <div className="mx-auto max-w-7xl space-y-6 px-4 pt-6">
        <StudyScopeSwitch />
        {scope === 'both' && (
          <>
            <StudyTimeChart />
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
        {side === 'stem' && (
          <div className="pb-8">
            {/* With both, the chart above has the choice of the period for the whole page. */}
            <StemStats hasPeriod={scope !== 'both'} />
          </div>
        )}
      </div>
      {side === 'languages' && (
        <Suspense fallback={<PageLoader />}>
          <StatsScreen hasLanguageChoice={scope !== 'both'} />
        </Suspense>
      )}
    </>
  );
}
