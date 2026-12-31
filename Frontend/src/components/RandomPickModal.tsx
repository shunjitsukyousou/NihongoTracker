import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dices } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getImmersionListStatsFn } from '../api/trackerApi';
import { IMediaDocument } from '../types';
import { useUserDataStore } from '../store/userData';
import { hasAdultCover } from '../utils/adultCover';
import {
  mediaSelectionKey,
  pickRandomMedia,
  type RandomPickScope,
} from '../utils/immersionList';
import { DEFAULT_READING_SPEED_CPH } from '../utils/immersionListStats';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { planText, planTonight, readFreeMinutes, TIME_CHOICES } from '../utils/tonight';
import Field from './ui/Field';
import Modal from './ui/Modal';
import Spinner from './ui/Spinner';
import { BTN } from './ui/buttons';

const SCOPE_LABELS = {
  backlog: 'Whole backlog',
  planning: 'Planning',
};

const EMPTY_LABELS = {
  backlog: 'No unfinished title that is not dropped matches the type filter.',
  planning: 'No title with the Planning status matches the type filter.',
};

const SCOPES: RandomPickScope[] = ['planning', 'backlog'];

const KNOWN_CHOICES = [
  { percent: 0, label: 'Any' },
  { percent: 70, label: '70%' },
  { percent: 80, label: '80%' },
  { percent: 90, label: '90%' },
];

interface RandomPickModalProps {
  onClose: () => void;
  username?: string;
  /** The titles of the list that match the type filter. */
  media: IMediaDocument[];
}

/** Picks a random title of the list, also one that fits in the free time. Mount it only while it is open. */
function RandomPickModal({ onClose, username, media }: RandomPickModalProps) {
  const { user } = useUserDataStore();
  const blurAdult = user?.settings?.blurAdultContent ?? true;
  const [scope, setScope] = useState<RandomPickScope>('planning');
  // The pick follows from this number, so it also changes with the scope and the time.
  const [draw, setDraw] = useState<{ value: number; previous: string | null }>(() => ({ value: Math.random(), previous: null }));
  const [time, setTime] = useState('');
  const [leastKnown, setLeastKnown] = useState(0);
  const free = readFreeMinutes(time);
  const hasTime = time.trim() !== '';

  // The lengths that a title lacks come from Jiten, so this can take a moment.
  const { data: extra, isLoading } = useQuery({
    queryKey: ['ImmersionListStats', username, undefined],
    queryFn: () => getImmersionListStatsFn(username!),
    enabled: Boolean(username) && hasTime,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  const speeds = {
    charsPerHour: extra?.readingSpeed.charsPerHour ?? DEFAULT_READING_SPEED_CPH,
    characterCounts: extra?.characterCounts,
  };
  const plan = (item: IMediaDocument) => (free ? planTonight(item, free, speeds) : null);
  const hasKnown = media.some((item) => typeof item.knownWords === 'number');
  const fitting = media.filter((item) => (!hasTime || plan(item)) && (!leastKnown || (item.knownWords ?? -1) >= leastKnown));
  const pick = pickRandomMedia(fitting, scope, draw.previous, () => draw.value);
  const pickPlan = pick && plan(pick);
  const image = pick ? pick.contentImage || pick.coverImage : null;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="What should I start next?"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setDraw({ value: Math.random(), previous: pick && mediaSelectionKey(pick) })}
          >
            <Dices className="w-4 h-4" />
            Pick another
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="join w-full" role="group" aria-label="Pick from">
          {SCOPES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              className={`flex-1 ${scope === value ? BTN.segmentActive : BTN.segment}`}
              onClick={() => {
                setScope(value);
                setDraw({ value: Math.random(), previous: null });
              }}
            >
              {SCOPE_LABELS[value]}
            </button>
          ))}
        </div>
        <Field
          label="How many minutes do you have?"
          error={hasTime && !free ? 'Enter a whole number from 1 to 1440' : undefined}
        >
          {(id) => (
            <div className="flex flex-wrap items-center gap-2">
              <input
                id={id}
                type="number"
                min={1}
                className="input input-sm w-24 focus:input-primary"
                placeholder="Any"
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
              {TIME_CHOICES.map(({ minutes, label }) => (
                <button
                  key={minutes}
                  type="button"
                  className="btn btn-ghost btn-sm px-2"
                  onClick={() => setTime(String(minutes))}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </Field>
        {hasKnown && (
          <div className="space-y-1">
            <p className="text-sm font-medium" id="least-known">
              Known words, at least
            </p>
            <div className="join w-full" role="group" aria-labelledby="least-known">
              {KNOWN_CHOICES.map(({ percent, label }) => (
                <button
                  key={percent}
                  type="button"
                  aria-pressed={leastKnown === percent}
                  className={`flex-1 ${leastKnown === percent ? BTN.segmentActive : BTN.segment}`}
                  onClick={() => setLeastKnown(percent)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {hasTime && isLoading ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : pick ? (
          <Link
            to={`/${encodeURIComponent(pick.type)}/${encodeURIComponent(pick.contentId)}`}
            className="flex items-center gap-4 rounded-box surface-muted p-3 hover:bg-base-200"
            onClick={onClose}
          >
            {image ? (
              <img
                src={image}
                alt=""
                className={`h-28 w-20 shrink-0 rounded-field object-cover ${blurAdult && hasAdultCover(pick) ? 'blur-sm' : ''}`}
              />
            ) : null}
            <span className="min-w-0">
              <span className="block text-lg font-semibold line-clamp-3" lang={titleLang(pick)}>
                {getMediaDisplayTitle(pick)}
              </span>
              {pickPlan && <span className="block text-sm">{planText(pickPlan)}</span>}
              {typeof pick.knownWords === 'number' && (
                <span className="block text-sm">{`You know about ${pick.knownWords}% of its words`}</span>
              )}
              <span className="block text-sm text-base-content/70">Open the title page</span>
            </span>
          </Link>
        ) : (
          <p className="text-sm text-base-content/70">
            {leastKnown
              ? 'No title with so many known words matches.'
              : free
                ? 'No title with a known length fits in this time.'
                : EMPTY_LABELS[scope]}
          </p>
        )}
      </div>
    </Modal>
  );
}

export default RandomPickModal;
