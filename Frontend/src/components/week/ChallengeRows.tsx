import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, X } from 'lucide-react';
import { toast } from 'react-toastify';
import { refuseChallengeFn, type Challenge } from '../../api/studyApi';
import { CHALLENGES_KEY } from '../../hooks/useStudy';
import { getApiErrorMessage } from '../../utils/apiError';
import { amountText, challengeName } from '../../utils/challenges';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import { BTN } from '../ui/buttons';

/** The challenges with their progress. A refused one goes away until the owner takes it back. */
export default function ChallengeRows({ challenges, className }: { challenges: Challenge[]; className: string }) {
  const queryClient = useQueryClient();
  const refuse = useMutation({
    mutationFn: refuseChallengeFn,
    onSuccess: (answer) => queryClient.setQueryData(CHALLENGES_KEY, answer),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const refused = challenges.filter(({ isRefused }) => isRefused);
  const open = challenges.filter(({ isRefused }) => !isRefused);
  return (
    <div className="surface p-4 sm:p-5">
      {open.length > 0 && (
        <ul className={className}>
          {open.map((challenge) => {
            const { id, metric, progress, target, usual } = challenge;
            const name = challengeName(challenge);
            const isDone = progress >= target;
            return (
              <li key={id} aria-label={name} className="min-w-0 space-y-1.5">
                <div className="flex min-h-8 items-center justify-between gap-2">
                  <span className="min-w-0 font-medium break-words">{name}</span>
                  {isDone ? (
                    <CircleCheck className="h-5 w-5 shrink-0 text-success" role="img" aria-label="Done" />
                  ) : (
                    <button
                      type="button"
                      className={BTN.icon}
                      aria-label={`Refuse: ${name}`}
                      title="Refuse"
                      disabled={refuse.isPending}
                      onClick={() => refuse.mutate({ id, isRefused: true })}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <progress
                  className={isDone ? 'progress progress-success block w-full' : 'progress progress-primary block w-full'}
                  value={Math.min(progress, target)}
                  max={target}
                  aria-label="Progress"
                />
                <p className="flex flex-wrap justify-between gap-x-3 text-xs text-base-content/70 tabular-nums">
                  <span>{amountText(metric, progress)}</span>
                  <span>Usually {amountText(metric, usual)}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {refused.length > 0 && (
        <div className={open.length ? 'mt-3 flex items-center justify-between gap-3 border-t border-base-300 pt-3 text-sm' : 'flex items-center justify-between gap-3 text-sm'}>
          <span className="text-base-content/70">
            {refused.length} {plural(refused.length, 'refused challenge', 'refused challenges')}
          </span>
          <Button
            appearance="ghost"
            size="sm"
            disabled={refuse.isPending}
            onClick={() => refuse.mutate({ id: refused[refused.length - 1].id, isRefused: false })}
          >
            Bring back
          </Button>
        </div>
      )}
    </div>
  );
}
