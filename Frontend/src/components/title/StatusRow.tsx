import { useState } from 'react';
import { MEDIA_STATUS_CONFIG } from '../../constants/mediaStatusConfig';
import type { MediaStatus, StatusFilter } from '../../utils/immersionList';
import Spinner from '../ui/Spinner';

/** A new title usually starts with Planning. */
const ORDER: MediaStatus[] = ['planning', 'in_progress', 'completed', 'paused', 'dropped'];

const COLORS: Record<MediaStatus, { text: string; icon: string; chosen: string }> = {
  planning: { text: 'text-info', icon: 'text-info hover:bg-base-content/10', chosen: 'bg-info text-info-content' },
  in_progress: { text: 'text-base-content', icon: 'text-primary hover:bg-base-content/10', chosen: 'bg-primary text-primary-content' },
  completed: { text: 'text-success', icon: 'text-success hover:bg-base-content/10', chosen: 'bg-success text-success-content' },
  paused: { text: 'text-warning', icon: 'text-warning hover:bg-base-content/10', chosen: 'bg-warning text-warning-content' },
  dropped: { text: 'text-error', icon: 'text-error hover:bg-base-content/10', chosen: 'bg-error text-error-content' },
};

interface StatusRowProps {
  heading: string;
  status: StatusFilter | null;
  onChoose: (status: MediaStatus) => void;
  /** In a menu, the icons are items of the menu. */
  isMenu?: boolean;
  isBusy?: boolean;
  /** Replaces "In progress" for a repeat, such as "Rewatching". */
  repeating?: string | null;
  /** More than one title has no common status to show. */
  isForMany?: boolean;
}

/** The statuses of a title as icons, for one press. The name of the icon under the pointer shows above them. */
export default function StatusRow({ heading, status, onChoose, isMenu = false, isBusy = false, repeating, isForMany = false }: StatusRowProps) {
  const [pointed, setPointed] = useState<MediaStatus | null>(null);
  const current = status === 'unset' ? null : status;
  const named = pointed ?? current;
  const labelOf = (value: MediaStatus) => (value === 'in_progress' && repeating) || MEDIA_STATUS_CONFIG[value].label;

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const place = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    buttons[(place + step + buttons.length) % buttons.length].focus();
  };

  return (
    <div role="group" aria-label={heading} className="text-sm" onKeyDown={onKeyDown}>
      <div className="flex items-center justify-between gap-2 px-2 pb-1.5 pt-1">
        <span className="font-semibold">{heading}</span>
        {isBusy ? (
          <Spinner size="xs" />
        ) : (
          <span className={named ? COLORS[named].text : 'text-base-content/70'} aria-hidden="true">
            {named ? labelOf(named) : !isForMany && 'None'}
          </span>
        )}
      </div>
      <div className="flex gap-0.5" onPointerLeave={() => setPointed(null)}>
        {ORDER.map((value) => {
          const Icon = MEDIA_STATUS_CONFIG[value].icon;
          const isChosen = value === current;
          return (
            <button
              key={value}
              type="button"
              {...(isMenu ? { role: 'menuitemradio', 'aria-checked': isChosen } : { 'aria-pressed': isChosen })}
              aria-label={labelOf(value)}
              // The focus stays on the icon while the change is saved.
              aria-disabled={isBusy || undefined}
              className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-field ${isChosen ? COLORS[value].chosen : COLORS[value].icon}`}
              onPointerEnter={() => setPointed(value)}
              onFocus={(event) => event.currentTarget.matches(':focus-visible') && setPointed(value)}
              onBlur={() => setPointed(null)}
              onClick={() => !isBusy && onChoose(value)}
            >
              <Icon className="size-[1.15rem]" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
