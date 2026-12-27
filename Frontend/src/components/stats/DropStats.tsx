import { useState } from 'react';
import { Ban } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import type { IMediaDocument } from '../../types';
import { DROP_RANGES, dropReport, type DropKind } from '../../utils/drops';
import { languageName } from '../../utils/immersionLanguages';
import { mediaSelectionKey } from '../../utils/immersionList';
import { getLogTypeLabel } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import LanguageDot from '../LanguageDot';
import Button from '../ui/Button';
import PictureButton from '../PictureButton';

/** The titles that show without a press. */
const SHORT_LIST = 6;

const percent = (part: number) => `${Math.round(part * 100)}%`;

interface DropStatsProps {
  /** The titles of the list with the chosen types. */
  media: IMediaDocument[];
  characterCounts?: Record<string, number>;
}

/** How far the owner gets before a drop, and which kinds the owner drops most. Nothing without a dropped title. */
export default function DropStats({ media, characterCounts }: DropStatsProps) {
  const [showsAll, setShowsAll] = useState(false);
  const { formatDateOnly } = useDateFormatting();
  const languages = useImmersionLanguages();
  const { titles, started, known, usual, ranges, unstarted, byType, byLanguage } = dropReport(media, characterCounts);
  if (!titles.length) return null;
  const most = Math.max(...ranges, 1);
  const shown = showsAll ? titles : titles.slice(0, SHORT_LIST);
  const kinds = (name: string, rows: DropKind[], head: (id: string) => React.ReactNode) => (
    <div className="overflow-x-auto">
      <table className="table table-sm" aria-label={`Drops by ${name.toLowerCase()}`}>
        <thead>
          <tr>
            <th scope="col">{name}</th>
            <th scope="col" className="text-right">Dropped</th>
            <th scope="col" className="text-right">Usually at</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, started: all, dropped, usual: point }) => (
            <tr key={id}>
              <th scope="row" className="font-medium">
                <span className="flex items-center gap-2">{head(id)}</span>
              </th>
              <td className="text-right whitespace-nowrap tabular-nums">
                {dropped} of {all}, {percent(dropped / all)}
              </td>
              <td className="text-right tabular-nums">{point === null ? '-' : percent(point)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="card surface" aria-label="What you drop">
      <div className="card-body gap-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="card-title text-lg">
              <Ban className="h-5 w-5 text-error" />
              What you drop
            </h3>
            <PictureButton title="What you drop" />
          </div>
          <p className="mt-1 text-base-content/80">
            You dropped {titles.length} of {started} started {plural(started, 'title', 'titles')}
            {usual !== null && `, usually at ${percent(usual)}`}.
          </p>
        </div>
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
            {known > 0 && (
              <ul className="space-y-2 text-sm" aria-label="Point of the drop">
                {DROP_RANGES.map((name, index) => (
                  <li key={name} className="flex items-center gap-3">
                    <span className="w-28 shrink-0">{name}</span>
                    <span className="h-2 flex-1 rounded-full bg-base-300" aria-hidden="true">
                      <span className="block h-2 rounded-full bg-error" style={{ width: `${(ranges[index] / most) * 100}%` }} />
                    </span>
                    <span className="w-6 text-right text-base-content/70 tabular-nums">{ranges[index]}</span>
                  </li>
                ))}
              </ul>
            )}
            {kinds('Type', byType, (id) => (
              <>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: getMediaTypeColor(id) }} aria-hidden="true" />
                {getLogTypeLabel(id) ?? id}
              </>
            ))}
            {languages.length > 1 &&
              kinds('Language', byLanguage, (id) => (
                <>
                  <LanguageDot code={id} />
                  {languageName(id)}
                </>
              ))}
          </div>
          <div className="min-w-0 space-y-3">
            <ul className="divide-y divide-base-300 text-sm" aria-label="Dropped titles">
              {shown.map(({ media: title, progress, minutes }) => (
                <li key={mediaSelectionKey(title)} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <Link
                      to={`/${title.type}/${title.contentId}`}
                      className="line-clamp-2 font-medium break-words hover:underline"
                      lang={titleLang(title)}
                    >
                      {getMediaDisplayTitle(title, title.contentId)}
                    </Link>
                    {title.lastLogDate && (
                      <span className="block text-xs text-base-content/70">Last log: {formatDateOnly(title.lastLogDate)}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-base-content/70 tabular-nums">
                    {progress === null ? hoursText(minutes) : percent(progress)}
                  </span>
                </li>
              ))}
            </ul>
            {titles.length > SHORT_LIST && (
              <Button size="sm" appearance="outline" onClick={() => setShowsAll(!showsAll)}>
                {showsAll ? 'Show fewer' : `Show all ${titles.length}`}
              </Button>
            )}
          </div>
        </div>
        {(known < titles.length || unstarted > 0) && (
          <div className="space-y-1 text-sm text-base-content/70">
            {known < titles.length && (
              <p>
                {titles.length - known} {plural(titles.length - known, 'title has', 'titles have')} no known length, so{' '}
                {plural(titles.length - known, 'it shows its', 'they show their')} time.
              </p>
            )}
            {unstarted > 0 && (
              <p>
                {unstarted} more {plural(unstarted, 'title was', 'titles were')} dropped without a log, and {plural(unstarted, 'does', 'do')} not count
                here.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
