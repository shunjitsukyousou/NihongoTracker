import { useState } from 'react';
import { MEDIA_STATUS_CONFIG } from '../../constants/mediaStatusConfig';
import type { MediaStatus, StatusFilter } from '../../utils/immersionList';

/** A title in Browse is usually a new one, so Planning is the first. */
const ORDER: MediaStatus[] = ['planning', 'in_progress', 'completed', 'paused', 'dropped'];

const COLORS: Record<MediaStatus, { text: string; icon: string; chosen: string }> = {
  planning: { text: 'text-info', icon: 'text-info hover:bg-base-content/10', chosen: 'bg-info text-info-content' },
  in_progress: { text: 'text-base-content', icon: 'text-primary hover:bg-base-content/10', chosen: 'bg-primary text-primary-content' },
  completed: { text: 'text-success', icon: 'text-success hover:bg-base-content/10', chosen: 'bg-success text-success-content' },
  paused: { text: 'text-warning', icon: 'text-warning hover:bg-base-content/10', chosen: 'bg-warning text-warning-content' },
  dropped: { text: 'text-error', icon: 'text-error hover:bg-base-content/10', chosen: 'bg-error text-error-content' },
};

/** The statuses of a title as icons, for one press. The name of the icon under the pointer shows above them. */
export default function StatusRow({ status, onChoose }: { status: StatusFilter | null; onChoose: (status: MediaStatus) => void }) {
  const [pointed, setPointed] = useState<MediaStatus | null>(null);
  const current = status === 'unset' ? null : status;
  const named = pointed ?? current;

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const place = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    buttons[(place + step + buttons.length) % buttons.length].focus();
  };

  return (
    <li role="none" className="border-b border-base-content/10 pb-2 mb-2">
      <div
        role="group"
        aria-label="Set status"
        className="block p-0 hover:bg-transparent active:bg-transparent active:text-base-content"
        onKeyDown={onKeyDown}
      >
        <div className="flex justify-between gap-2 px-2 pb-1.5 pt-1">
          <span className="font-semibold">Set status</span>
          <span className={named ? COLORS[named].text : 'text-base-content/70'} aria-hidden="true">
            {named ? MEDIA_STATUS_CONFIG[named].label : 'None'}
          </span>
        </div>
        <div className="flex gap-0.5" onPointerLeave={() => setPointed(null)}>
          {ORDER.map((value) => {
            const { label, icon: Icon } = MEDIA_STATUS_CONFIG[value];
            const isChosen = value === current;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={isChosen}
                aria-label={label}
                className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-field ${isChosen ? COLORS[value].chosen : COLORS[value].icon}`}
                onPointerEnter={() => setPointed(value)}
                onFocus={(event) => event.currentTarget.matches(':focus-visible') && setPointed(value)}
                onBlur={() => setPointed(null)}
                onClick={() => onChoose(value)}
              >
                <Icon className="size-[1.15rem]" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </li>
  );
}
