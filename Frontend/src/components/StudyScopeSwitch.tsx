import { useStudyScopeStore, type StudyScope } from '../store/studyScope';

const CHOICES: { scope: StudyScope; label: string }[] = [
  { scope: 'languages', label: 'Languages' },
  { scope: 'stem', label: 'STEM' },
  { scope: 'both', label: 'Both' },
];

/** Chooses the side of the app: language study, STEM study, or both. */
export default function StudyScopeSwitch({ className = '' }: { className?: string }) {
  const { scope: current, setScope } = useStudyScopeStore();
  return (
    <div className={`join ${className}`} role="group" aria-label="Kind of study">
      {CHOICES.map(({ scope, label }) => (
        <button
          key={scope}
          type="button"
          aria-pressed={current === scope}
          className={current === scope ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
          onClick={() => setScope(scope)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
