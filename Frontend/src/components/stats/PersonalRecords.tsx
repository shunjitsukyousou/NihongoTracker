import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getRecordsFn, type LanguageRecords, type RecordSession, type RecordTime, type SideRecords } from '../../api/rewardsApi';
import { minutesText } from '../../stem/labels';
import { useStatsLanguage } from '../../store/statsLanguage';
import { languageName } from '../../utils/immersionLanguages';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { dayText } from '../../utils/period';
import { mediaSelectionKey } from '../../utils/immersionList';
import { titleKeyPath } from '../../utils/titleKeys';
import LanguageDot from '../LanguageDot';
import { StatsCard } from './StatsParts';

const timeText = ({ from, to, minutes }: RecordTime) => `${minutesText(minutes)}, ${from === to ? dayText(from) : `week of ${dayText(from)}`}`;

/**
 * The longest day, the best week, and the fastest sessions. They count all time, so the period of the
 * page does not change them. Nothing shows before the first one.
 */
export default function PersonalRecords({ side }: { side: 'languages' | 'stem' | 'both' }) {
  const chosen = useStatsLanguage();
  // A change of ['study'] also loads the records again.
  const { data } = useQuery({ queryKey: ['study', 'records'], queryFn: getRecordsFn });
  if (!data) return null;
  const language = side === 'languages' ? chosen : undefined;
  const own: SideRecords | undefined = language ? data.byLanguage[language] : data[side];
  const speeds = Object.entries(side === 'languages' ? data.byLanguage : {})
    .filter(([code, { speed }]) => speed && (!language || code === language))
    .sort(([, a], [, b]) => b.speed!.day.localeCompare(a.speed!.day)) as [string, LanguageRecords & { speed: NonNullable<LanguageRecords['speed']> }][];
  if (!own?.day && !speeds.length) return null;
  return (
    <StatsCard title="Records of all time">
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {own?.day && (
          <Row name="Longest day" value={minutesText(own.day.minutes)} before={own.day.before && timeText(own.day.before)}>
            <Link to={`/day?day=${own.day.from}`} className="link-hover">
              {dayText(own.day.from)}
            </Link>
          </Row>
        )}
        {own?.week && (
          <Row name="Best week" value={minutesText(own.week.minutes)} before={own.week.before && timeText(own.week.before)}>
            {dayText(own.week.from)} to {dayText(own.week.to)}
          </Row>
        )}
        {speeds.map(([code, { speed }]) => (
          <Row
            key={code}
            name={
              <>
                {speeds.length > 1 && <LanguageDot code={code} />}
                {speeds.length > 1 ? `Fastest session in ${languageName(code)}` : 'Fastest reading session'}
              </>
            }
            value={`${numberText(speed.charsPerHour)}/h`}
            before={speed.before && `${numberText(speed.before.charsPerHour)}/h, ${dayText(speed.before.day)}`}
          >
            <SessionTitle session={speed} language={code} />, {dayText(speed.day)}
          </Row>
        ))}
      </ul>
    </StatsCard>
  );
}

function SessionTitle({ session: { media, description }, language }: { session: RecordSession; language: string }) {
  if (!media) return <span lang={textLang(description, language)}>{description || 'Reading'}</span>;
  return (
    <Link to={titleKeyPath(mediaSelectionKey(media))} className="link-hover" lang={titleLang(media, language)}>
      {getMediaDisplayTitle(media)}
    </Link>
  );
}

function Row({ name, value, before, children }: { name: ReactNode; value: string; before: string | null; children: ReactNode }) {
  return (
    <li className="min-w-0">
      <p className="flex items-center gap-2 text-sm text-base-content/70">{name}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-sm break-words">{children}</p>
      {before && <p className="text-xs text-base-content/70 tabular-nums">Before: {before}</p>}
    </li>
  );
}
