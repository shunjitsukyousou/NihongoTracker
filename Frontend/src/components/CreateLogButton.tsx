import type { ReactNode } from 'react';
import { Atom, Languages } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useStudyScope } from '../store/studyScope';
import ActionMenu from './ui/ActionMenu';

interface CreateLogButtonProps {
  className: string;
  /** Names a button that has only an icon. */
  label?: string;
  /** The page that Android Back opens when the app has no history. */
  nativeFrom?: string;
  active?: boolean;
  children: ReactNode;
}

/** Opens the log form of the chosen kind of study. With both kinds, it asks which one. */
export default function CreateLogButton({ className, label, nativeFrom, active, children }: CreateLogButtonProps) {
  const scope = useStudyScope();
  const navigate = useNavigate();
  const state = nativeFrom ? { nativeFrom } : undefined;

  if (scope !== 'both')
    return (
      <Link
        to={scope === 'stem' ? '/stem/log' : '/log'}
        state={state}
        className={className}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
      >
        {children}
      </Link>
    );
  return (
    <ActionMenu
      label="Create log"
      trigger={{ className, label, content: children }}
      actions={[
        { label: 'Language log', icon: Languages, onSelect: () => navigate('/log', { state }) },
        { label: 'STEM log', icon: Atom, onSelect: () => navigate('/stem/log', { state }) },
      ]}
    />
  );
}
