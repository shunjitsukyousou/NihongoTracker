import { useEffect, useState } from 'react';
import { useTimezone } from '../hooks/useTimezone';
import { dayOf } from '../stem/studyDays';
import { useStudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import { parseDateValue } from '../utils/dateInput';
import { getLocale } from '../utils/timezone';
import GettingStartedModal from './GettingStartedModal';
import StatsLanguageSwitcher from './StatsLanguageSwitcher';
import StudyScopeSwitch from './StudyScopeSwitch';
import ActivityList from './home/ActivityList';
import ContinueList from './home/ContinueList';
import LevelPicks from './home/LevelPicks';
import MonthCard from './home/MonthCard';
import OnThisDay from './home/OnThisDay';
import TodayCard from './home/TodayCard';
import WaitingRow from './home/WaitingRow';
import PageContainer from './ui/PageContainer';

/** Home. All kinds of study use the same parts, and the switch chooses what they count. */
export default function Dashboard() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const { timezone, dayStartHour } = useTimezone();
  const [onboardingOpen, setOnboardingOpen] = useState(false);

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
      <GettingStartedModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {today.toLocaleDateString(getLocale(), { weekday: 'long', month: 'long', day: 'numeric' })}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <StudyScopeSwitch />
          {scope !== 'stem' && <StatsLanguageSwitcher />}
        </div>
      </div>
      <TodayCard />
      <WaitingRow />
      <ContinueList />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <ActivityList />
        <div className="min-w-0 space-y-8">
          <MonthCard />
          <OnThisDay />
          {scope !== 'stem' && <LevelPicks />}
        </div>
      </div>
    </PageContainer>
  );
}
