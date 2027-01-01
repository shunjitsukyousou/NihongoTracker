import { numberText } from '../../utils/numberText';
import { dayText } from '../../utils/period';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import type { Chapter } from '../../utils/storyChapters';
import { shortNumber } from '../../utils/storyText';
import PictureButton from '../PictureButton';

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(2024, month, 1).toLocaleDateString('en', { month: 'short' }),
);

/** The head of a chapter: the year, its numbers, and its months with the new levels below them. */
export default function YearHead({ chapter, longestMonth }: { chapter: Chapter; longestMonth: number }) {
  const { year, months, chars, finished, level, dots, labels } = chapter;
  const minutes = months.reduce((sum, month) => sum + month, 0);
  const numbers = [
    { value: minutes < 60 ? hoursText(minutes) : `${numberText(minutes / 60)} h`, label: 'of immersion', isShown: minutes > 0 },
    { value: shortNumber(chars), label: 'characters', isShown: chars > 0 },
    { value: numberText(finished), label: `${plural(finished, 'title', 'titles')} finished`, isShown: finished > 0 },
    {
      value: level.start === level.end ? numberText(level.end) : `${level.start} to ${level.end}`,
      label: 'level',
      isShown: minutes > 0 || level.start !== level.end,
    },
  ].filter(({ isShown }) => isShown);

  return (
    <div className="surface p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <h2 className="text-7xl leading-none font-extrabold tracking-tighter sm:text-8xl">{year}</h2>
        {numbers.length > 0 && (
          <div className="flex w-full items-start gap-x-4 sm:w-auto">
            <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-3 sm:flex">
              {numbers.map(({ value, label }) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-sm text-base-content/70">{label}</dt>
                  <dd className="text-2xl font-bold tracking-tight whitespace-nowrap">{value}</dd>
                </div>
              ))}
            </dl>
            <PictureButton title={`Story of ${year}`} details={[]} />
          </div>
        )}
      </div>
      {minutes > 0 && (
        <ol className="mt-8 grid grid-cols-12 gap-1 sm:gap-2" aria-label={`Months of ${year}`}>
          {months.map((time, month) => {
            const text = `${MONTHS[month]}: ${hoursText(time)}`;
            return (
              <li key={MONTHS[month]} title={text}>
                <span className="sr-only">{text}</span>
                <span className="flex h-24 items-end" aria-hidden="true">
                  <span
                    className={time > 0 ? 'block w-full rounded-t-sm bg-primary' : 'block w-full bg-base-content/20'}
                    style={{ height: `${Math.max(2, (time / longestMonth) * 100)}%` }}
                  />
                </span>
                <span className="mt-2 block text-center text-xs text-base-content/70" aria-hidden="true">
                  {MONTHS[month].slice(0, 1)}
                  <span className="hidden sm:inline">{MONTHS[month].slice(1)}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {dots.length > 0 && (
        <div className="relative mt-4 h-8 border-t-2 border-base-content/15" role="group" aria-label={`New levels in ${year}`}>
          {dots.map((dot) => (
            <span
              key={dot.level}
              title={`Level ${dot.level}: ${dayText(dot.day)}`}
              className="absolute -top-1.5 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-primary ring-2 ring-base-100"
              style={{ left: `${dot.at}%` }}
            />
          ))}
          {labels.map(({ levels, at }, index) => (
            <span
              key={levels[0]}
              className="absolute top-3 -translate-x-1/2 text-xs font-semibold whitespace-nowrap"
              style={{ left: `clamp(1.5rem, ${at}%, 100% - 1.5rem)` }}
            >
              {/* A narrow phone has no room for the word at each level. */}
              <span className={index === 0 && labels.length === 1 ? undefined : 'sr-only sm:not-sr-only'}>Level </span>
              {levels.join(', ')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
