import { useState } from 'react';
import { Target } from 'lucide-react';
import { useSessionTarget } from '../../hooks/useSessionTarget';
import type { TargetSource } from '../../utils/sessionTarget';
import Button from '../ui/Button';
import TargetBar from './TargetBar';
import TargetForm from './TargetForm';

/** The target of a session on the page of its timer. */
export default function SessionTarget({ source }: { source: TargetSource }) {
  const target = useSessionTarget(source);
  const [isOpen, setOpen] = useState(false);
  if (isOpen) return <TargetForm source={source} target={target} onClose={() => setOpen(false)} />;
  return (
    <div className="flex w-full items-center gap-3">
      {target && <TargetBar target={target} source={source} />}
      <Button size="sm" appearance="ghost" className={target ? '' : 'mx-auto'} onClick={() => setOpen(true)}>
        <Target className="h-4 w-4" />
        {target ? 'Change' : 'Set a target'}
      </Button>
    </div>
  );
}
