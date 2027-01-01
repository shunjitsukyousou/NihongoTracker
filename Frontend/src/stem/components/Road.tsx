import { Check, Flag, History, MapPin } from 'lucide-react';
import { NAME_WIDTH, STOP_SIZE, type RoadLayout } from '../roadLayout';
import { DONE_COLOR, isPassed, LOOKS, type Look } from '../roadLooks';

export interface RoadStop {
  id: string;
  name: string;
  detail?: string;
  look: Look;
  /** The part that is done, from 0 to 1. */
  part?: number;
  /** The picked stop needs this one. */
  isNeeded?: boolean;
}

interface RoadProps {
  stops: RoadStop[];
  width: number;
  layout: RoadLayout;
  /** The stop where the user is. */
  here?: string;
  picked?: string;
  onPick: (id: string) => void;
  /** Opens the page of a stop after a double click. */
  onOpen?: (id: string) => void;
}

/** A road with a stop for each module or skill, in the order to take them. */
export default function Road({ stops, width, layout, here, picked, onPick, onOpen }: RoadProps) {
  const { points, line, height, thickness, isNarrow } = layout;
  const place = stops.findIndex((stop) => stop.id === here);
  const isFinished = place < 0 && stops.every((stop) => isPassed(stop.look));
  const end = points[stops.length];
  const whole = line(stops.length);
  return (
    <div className="relative" style={{ height }}>
      <svg className="absolute inset-0" width={width} height={height} fill="none" strokeLinejoin="round" aria-hidden="true">
        <path d={whole} stroke="color-mix(in oklab, var(--color-base-content) 14%, var(--color-base-100))" strokeWidth={thickness} />
        {(place >= 0 || isFinished) && (
          <path d={line(isFinished ? stops.length : place)} stroke={DONE_COLOR} strokeWidth={thickness} />
        )}
        <path d={whole} stroke="var(--color-base-content)" strokeOpacity={0.6} strokeWidth={2} strokeDasharray="12 12" />
      </svg>
      <ol>
        {stops.map((stop, index) => {
          const { x, y } = points[index];
          return (
            <li
              key={stop.id}
              className="absolute"
              style={
                isNarrow
                  ? { left: x - STOP_SIZE / 2, right: 8, top: y - STOP_SIZE / 2 }
                  : { left: x - NAME_WIDTH / 2, width: NAME_WIDTH, top: y - STOP_SIZE / 2 }
              }
            >
              <button
                type="button"
                aria-pressed={stop.id === picked}
                onClick={(event) => {
                  // The second click of a double click must not close the panel.
                  if (!onOpen || event.detail < 2) onPick(stop.id);
                }}
                style={{ scrollMargin: isNarrow ? '120px 0 320px' : '120px 0 48px' }}
                onDoubleClick={onOpen && (() => onOpen(stop.id))}
                className={
                  isNarrow
                    ? 'group flex w-full cursor-pointer items-center gap-3.5 text-left'
                    : 'group flex w-full cursor-pointer flex-col items-center gap-2 text-center'
                }
              >
                <StopSign stop={stop} number={index + 1} isPicked={stop.id === picked} isHere={index === place} />
                <span className="min-w-0">
                  <span
                    className={
                      LOOKS[stop.look].isQuiet
                        ? 'block text-sm leading-tight font-semibold text-base-content/80 group-hover:underline'
                        : 'block text-sm leading-tight font-semibold group-hover:underline'
                    }
                  >
                    {stop.name}
                  </span>
                  {stop.detail && (
                    <span className="mt-0.5 block text-xs text-base-content/70 tabular-nums">{stop.detail}</span>
                  )}
                  <span className="sr-only">{LOOKS[stop.look].label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <Flag
        className="absolute h-9 w-9 fill-current"
        style={{ left: end.x - 6, top: end.y - 34 }}
        role="img"
        aria-label="End of the road"
      />
    </div>
  );
}

function StopSign({ stop, number, isPicked, isHere }: { stop: RoadStop; number: number; isPicked: boolean; isHere: boolean }) {
  const { look, part, isNeeded } = stop;
  const { ring } = LOOKS[look];
  const passed = isPassed(look);
  const gap = '0 0 0 4px var(--color-base-100)';
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-full"
      style={{
        width: STOP_SIZE,
        height: STOP_SIZE,
        background: part && !passed ? `conic-gradient(var(--color-accent) ${part * 360}deg, ${ring} 0)` : ring,
        boxShadow: isPicked
          ? `${gap}, 0 0 0 7px var(--color-primary)`
          : isNeeded
            ? `${gap}, 0 0 0 6px var(--color-base-content)`
            : gap,
      }}
    >
      <span
        className="grid h-[38px] w-[38px] place-items-center rounded-full text-base font-bold tabular-nums"
        style={look === 'solid' ? { background: DONE_COLOR, color: 'white' } : { background: 'var(--color-base-100)' }}
      >
        {look === 'solid' ? (
          <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />
        ) : look === 'fading' ? (
          <History className="h-5 w-5 text-warning" aria-hidden="true" />
        ) : (
          number
        )}
      </span>
      {isHere && (
        <MapPin
          className="absolute -top-10 h-10 w-10 fill-primary text-primary-content"
          role="img"
          aria-label="You are here"
        />
      )}
    </span>
  );
}
