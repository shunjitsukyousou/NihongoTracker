import { Link } from 'react-router-dom';
import { useChallenges } from '../../hooks/useStudy';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { isInScope } from '../../utils/challenges';
import ChallengeRows from '../week/ChallengeRows';
import HomeSection from './HomeSection';

/** The small goals of this week. It is hidden without any, as in the first weeks. */
export default function ChallengesCard() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const { data } = useChallenges();
  const challenges = (data?.challenges ?? []).filter((challenge) => isInScope(challenge, scope));
  if (!challenges.length) return null;
  return (
    <HomeSection
      title="Challenges"
      action={
        <Link to={`/user/${username}/goals?tab=week`} className="link-hover text-sm text-base-content/70">
          Your week
        </Link>
      }
    >
      <ChallengeRows challenges={challenges} className="space-y-4" />
    </HomeSection>
  );
}
