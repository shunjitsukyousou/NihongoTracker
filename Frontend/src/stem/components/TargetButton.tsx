import { Target } from 'lucide-react';
import { setStemTargetFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { useNextSkills, useTargetChange } from '../queries';

/** Sets a skill or a field as a target, or takes the target away. */
export default function TargetButton({ id }: { id: string }) {
  const { data } = useNextSkills();
  const change = useTargetChange((isTarget: boolean) => setStemTargetFn(id, isTarget));
  if (!data) return null;
  const isTarget = data.targets.some((target) => target._id === id);
  return (
    <Button
      size="sm"
      variant={isTarget ? 'primary' : 'default'}
      aria-pressed={isTarget}
      loading={change.isPending}
      onClick={() => change.mutate(!isTarget)}
    >
      {!change.isPending && <Target className="h-4 w-4" />}
      Target
    </Button>
  );
}
