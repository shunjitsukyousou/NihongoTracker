import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DayItem } from '../../api/studyApi';
import { useAchievements } from '../../hooks/useAchievements';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { dayStudyQuery } from '../../hooks/useStudy';
import { useToday } from '../../hooks/useToday';
import { minutesText } from '../../stem/labels';
import { useStemTopics } from '../../stem/queries';
import type { TopicTree } from '../../stem/topicTree';
import type { StemLog } from '../../stem/types';
import type { ILog } from '../../types';
import { achievementIcon } from '../../utils/achievementIcon';
import { achievementName } from '../../utils/achievementText';
import { dayItemView } from '../../utils/dayItemView';
import { languageName, logLanguage } from '../../utils/immersionLanguages';
import { exerciseAmounts, itemAmounts, logAmounts, readingAmounts } from '../../utils/logAmounts';
import { getDayKeyInTimezone, shiftByDayStart } from '../../utils/timezone';
import AchievementGlyph from '../achievements/AchievementGlyph';
import { RARITY_COLOR } from '../achievements/rarity';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';

const sum = (items: DayItem[]) => items.reduce((total, { minutes }) => total + minutes, 0);

/** Everything that the owner logged on a day, by language and STEM. */
export default function DayCard({ day, name, style, onClose }: { day: string; name: string; style: CSSProperties; onClose: () => void }) {
  const card = useRef<HTMLElement>(null);
  const { zone } = useToday();
  const learned = useImmersionLanguages();
  const { tree } = useStemTopics();
  const { data: achievements } = useAchievements();
  const { data, isError, error, isFetching, refetch } = useQuery(dayStudyQuery(day));
  useEffect(() => card.current?.focus({ preventScroll: true }), []);

  const items = data?.items ?? [];
  const totals = itemAmounts(items);
  const languageOf = ({ side, log }: DayItem) => (side === 'languages' ? logLanguage(log as ILog) : null);
  const used = new Set(items.map(languageOf).filter((code) => code !== null));
  const groups = [
    ...[...new Set([...learned, ...used])].map((code) => ({ title: languageName(code), items: items.filter((item) => languageOf(item) === code) })),
    { title: 'STEM', items: items.filter(({ side }) => side === 'stem') },
  ].filter((group) => group.items.length > 0);
  const unlocked = (achievements ?? []).filter(
    ({ unlockedAt }) => unlockedAt && getDayKeyInTimezone(shiftByDayStart(unlockedAt, zone.dayStartHour), zone.timezone) === day,
  );

  return (
    <section
      ref={card}
      tabIndex={-1}
      data-no-picture
      aria-label={name}
      className="surface-raised absolute z-20 focus:outline-none"
      style={style}
    >
      <div className="flex items-start justify-between gap-3 py-3 pr-3 pl-5">
        <div>
          <h3 className="text-sm text-base-content/70">{name}</h3>
          <p className="min-h-8 text-2xl font-semibold tabular-nums">{data && minutesText(sum(items))}</p>
          {totals.length > 0 && <p className="text-sm text-base-content/70 tabular-nums">{totals.join(' · ')}</p>}
        </div>
        <Button size="sm" appearance="ghost" shape="circle" aria-label="Close" onClick={onClose}>
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="max-h-96 overflow-y-auto border-y border-base-300 px-5 py-1">
        {data ? (
          <>
            {groups.map((group) => (
              <Group key={group.title} title={group.title} minutes={sum(group.items)}>
                {group.items.map((item, index) => (
                  <ItemRow key={item.log?._id ?? `review-${index}`} item={item} tree={tree} />
                ))}
              </Group>
            ))}
            {unlocked.length > 0 && (
              <Group title="Achievements">
                {unlocked.map(({ key, rarity }) => (
                  <Row key={key} icon={<AchievementGlyph slug={achievementIcon(key)} pixels={18} color={RARITY_COLOR[rarity]} />} title={achievementName(key)} />
                ))}
              </Group>
            )}
            {!groups.length && !unlocked.length && <p className="py-6 text-base-content/70">Nothing logged on this day</p>}
          </>
        ) : isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <div className="skeleton my-3 h-32 rounded-box" />
        )}
      </div>
      <Link to={`/day?day=${day}`} className="link-hover inline-block px-5 py-3 text-sm font-semibold">
        Open the Day page
      </Link>
    </section>
  );
}

function Group({ title, minutes, children }: { title: string; minutes?: number; children: ReactNode }) {
  return (
    <section className="py-2" aria-label={title}>
      <h4 className="flex justify-between gap-3 text-sm text-base-content/70 tabular-nums">
        {title}
        {Boolean(minutes) && <span>{minutesText(minutes!)}</span>}
      </h4>
      <ul>{children}</ul>
    </section>
  );
}

function ItemRow({ item, tree }: { item: DayItem; tree: TopicTree }) {
  const { title, lang, label, to, icon } = dayItemView(item, tree);
  const amounts = !item.log
    ? []
    : item.side === 'stem'
      ? [...exerciseAmounts(item.log as StemLog), ...readingAmounts(item.log as StemLog)]
      : logAmounts(item.log as ILog);
  const note = [...(title === label ? [] : [label]), ...amounts].join(' · ');
  return <Row icon={icon} title={title} lang={lang} to={to} note={note} minutes={item.minutes} />;
}

interface RowProps {
  icon: ReactNode;
  title: string;
  lang?: string;
  to?: string;
  note?: string;
  minutes?: number;
}

function Row({ icon, title, lang, to, note, minutes }: RowProps) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" lang={lang}>
          {to ? (
            <Link to={to} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        {note && <p className="text-xs text-base-content/70 tabular-nums">{note}</p>}
      </div>
      {Boolean(minutes) && <span className="shrink-0 font-semibold tabular-nums">{minutesText(minutes!)}</span>}
    </li>
  );
}
