import { reachedAmount, targetText, type SessionTarget, type TargetSource } from '../../utils/sessionTarget';

/** The bar of a target. It fills until the session reaches the target. */
export default function TargetBar({ target, source }: { target: SessionTarget; source: TargetSource }) {
  const reached = reachedAmount(target, source);
  const isDone = reached >= target.amount;
  const text = targetText(target, reached);
  return (
    <div className="w-full space-y-1">
      <progress
        className={isDone ? 'progress progress-success block w-full' : 'progress progress-primary block w-full'}
        aria-label="Target"
        aria-valuetext={text}
        value={Math.min(reached, target.amount)}
        max={target.amount}
      />
      <p className="truncate text-xs text-base-content/70 tabular-nums">{isDone ? `Target reached · ${text}` : text}</p>
    </div>
  );
}
