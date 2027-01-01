import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { LayoutDashboard } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTimezone } from '../hooks/useTimezone';
import { dayOf } from '../stem/studyDays';
import { useStudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import type { HomeBlockId } from '../types';
import { resolveLayout } from '../utils/blockLayout';
import { parseDateValue } from '../utils/dateInput';
import { HOME_BLOCKS, homeColumns, homeRows } from '../utils/homeLayout';
import { LOG_SESSION } from '../utils/smallWindow';
import { getLocale } from '../utils/timezone';
import GettingStartedModal from './GettingStartedModal';
import StatsLanguageSwitcher from './StatsLanguageSwitcher';
import StudyScopeSwitch from './StudyScopeSwitch';
import ActivityList from './home/ActivityList';
import ChallengesCard from './home/ChallengesCard';
import ContinueList from './home/ContinueList';
import ExamPlan from './home/ExamPlan';
import HiddenWaiting from './home/HiddenWaiting';
import HomeLayoutModal from './home/HomeLayoutModal';
import LevelPicks from './home/LevelPicks';
import MonthCard from './home/MonthCard';
import OnThisDay from './home/OnThisDay';
import TodayCard from './home/TodayCard';
import WaitingRow from './home/WaitingRow';
import Button from './ui/Button';
import PageContainer from './ui/PageContainer';

const BLOCKS: Record<HomeBlockId, ReactNode> = {
  today: <TodayCard />,
  waiting: <WaitingRow />,
  examPlan: <ExamPlan />,
  continue: <ContinueList />,
  activity: <ActivityList />,
  challenges: <ChallengesCard />,
  month: <MonthCard />,
  onThisDay: <OnThisDay />,
  levelPicks: <LevelPicks />,
};

/** Home. All kinds of study use the same parts, and the switch chooses what they count. */
export default function Dashboard() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const { timezone, dayStartHour } = useTimezone();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [params] = useSearchParams();
  const saved = useUserDataStore((state) => state.user?.settings?.homeLayout);
  const [isEditing, setIsEditing] = useState(false);
  const [wantsWaiting, setWantsWaiting] = useState(false);
  const layout = resolveLayout(HOME_BLOCKS, saved);
  const hidesWaiting = layout.some(({ id, visible }) => id === 'waiting' && !visible);
  // The small window opens the log form of a session, which is in this block.
  const showsWaiting = wantsWaiting || params.has(LOG_SESSION);
  const shown = layout
    .filter(({ id, visible }) => visible || (id === 'waiting' && showsWaiting))
    .map(({ id }) => id)
    .filter((id) => (id !== 'levelPicks' || scope !== 'stem') && (id !== 'examPlan' || scope !== 'languages'));

  useEffect(() => {
    if (!username) return;
    try {
      if (sessionStorage.getItem('nihongoTracker:onboardingPending') === username) {
        sessionStorage.removeItem('nihongoTracker:onboardingPending');
        setOnboardingOpen(true);
      }
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }, [username]);

  const today = parseDateValue(dayOf(new Date(), { timezone, dayStartHour, weekStartsOn: 1 }))!;
  return (
    <PageContainer className="space-y-6 md:space-y-8">
      <HomeLayoutModal
        open={isEditing}
        onClose={() => {
          setIsEditing(false);
          setWantsWaiting(false);
        }}
      />
      <GettingStartedModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {today.toLocaleDateString(getLocale(), { weekday: 'long', month: 'long', day: 'numeric' })}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <StudyScopeSwitch />
          {scope !== 'stem' && <StatsLanguageSwitcher />}
          <Button appearance="ghost" size="sm" shape="square" title="Edit Home" aria-label="Edit Home" onClick={() => setIsEditing(true)}>
            <LayoutDashboard className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {hidesWaiting && !showsWaiting && <HiddenWaiting onShow={() => setWantsWaiting(true)} />}
      {homeRows(shown).map(({ id, ids }) => (ids ? <Columns key={id} ids={ids} /> : <Fragment key={id}>{BLOCKS[id]}</Fragment>))}
    </PageContainer>
  );
}

/** Blocks beside each other. A narrow window shows them below each other, in the order of the owner. */
function Columns({ ids }: { ids: HomeBlockId[] }) {
  if (ids.length === 1) return BLOCKS[ids[0]];
  if (!ids.includes('activity'))
    return (
      <div className="grid items-start gap-8 empty:hidden md:grid-cols-2 xl:grid-cols-3">
        {ids.map((id) => (
          <Fragment key={id}>{BLOCKS[id]}</Fragment>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col gap-8 lg:flex-row">
      {homeColumns(ids).map((column) => (
        <div
          key={column[0]}
          className={
            column[0] === 'activity'
              ? 'contents lg:block lg:min-w-0 lg:flex-1'
              : // A column whose blocks have nothing to show leaves its place to the activity.
                'contents lg:flex lg:w-96 lg:shrink-0 lg:flex-col lg:gap-8 lg:not-has-[>*>*]:hidden'
          }
        >
          {column.map((id) => (
            <div key={id} className="contents *:order-(--place)" style={{ '--place': ids.indexOf(id) } as CSSProperties}>
              {BLOCKS[id]}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
