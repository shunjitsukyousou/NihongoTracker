import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getQuizStatsFn, quizKeys, type DeckTotals, type QuizDay } from '../../api/quizApi';
import PeriodPicker from '../../components/PeriodPicker';
import { MetricTiles, StackedChart } from '../../components/stats/StatsParts';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { PictureDetails } from '../../contexts/pictureDetails';
import { usePeriod } from '../../hooks/usePeriod';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { rangeText } from '../../utils/period';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { quizBuckets, rightPercent, sumDays, type QuizMetric } from '../quizStats';

const PAGE = 10;

const LABELS: Record<QuizMetric, string> = { answers: 'Questions', right: 'Right', time: 'Time', quizzes: 'Quizzes' };

const METRICS = Object.keys(LABELS) as QuizMetric[];

const valueText = (metric: QuizMetric, value: number) =>
  metric === 'time' ? hoursText(value) : metric === 'right' ? `${value}%` : numberText(value);

/** The numbers of a channel in a period, with a chart, and the ones of each quiz. */
export default function QuizNumbers({ channel, index }: { channel: QuizChannel; index: DeckIndex }) {
  const { today, period, range, requested, typed, setPeriod } = usePeriod();
  const [metric, setMetric] = useState<QuizMetric>('answers');
  const query = useQuery({
    queryKey: quizKeys.stats(channel.id, requested),
    queryFn: () => getQuizStatsFn(channel.id, requested),
    placeholderData: keepPreviousData,
  });
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const { days, decks } = query.data;
  const sums = sumDays(days);
  const values: Record<QuizMetric, number> = {
    answers: sums.answers,
    right: rightPercent(sums) ?? 0,
    time: sums.seconds / 60,
    quizzes: sums.quizzes,
  };
  return (
    <PictureDetails value={[`Quizzes in #${channel.name}`, rangeText(range, today)]}>
      <section aria-label="Numbers" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker period={period} range={typed} onChange={setPeriod} />
        </div>
        <MetricTiles
          tiles={METRICS.map((id) => ({
            id,
            label: LABELS[id],
            value: values[id],
            text: id === 'right' && !sums.answers ? '-' : valueText(id, values[id]),
          }))}
          chosen={metric}
          onChange={setMetric}
        >
          {sums.answers > 0 && (
            <NumbersChart metric={metric} days={days} from={range.from ?? days[0].day} to={range.to ?? today} />
          )}
        </MetricTiles>
        {decks.length > 0 && <DeckNumbers channel={channel} index={index} decks={decks} />}
      </section>
    </PictureDetails>
  );
}

function NumbersChart({ metric, days, from, to }: { metric: QuizMetric; days: QuizDay[]; from: string; to: string }) {
  const { primary, success, warning, error } = useThemeColors(1);
  const buckets = quizBuckets(days, from, to);
  const line = (label: string, color: string, valueOf: (sums: ReturnType<typeof sumDays>) => number) => ({
    label,
    color,
    data: buckets.map(({ sums }) => valueOf(sums)),
  });
  const series = {
    answers: () => [
      line('Right at the first try', success, ({ firstTry }) => firstTry),
      line('Right later', warning, ({ right, firstTry }) => right - firstTry),
      line('Missed', error, ({ answers, right }) => answers - right),
    ],
    right: () => [line('Right', success, (sums) => rightPercent(sums) ?? 0)],
    time: () => [line('Time', primary, ({ seconds }) => seconds / 60)],
    quizzes: () => [line('Quizzes', primary, ({ quizzes }) => quizzes)],
  }[metric]();
  return (
    <StackedChart
      label={`${LABELS[metric]} by day`}
      labels={buckets.map(({ label }) => label)}
      series={series.filter(({ data }) => data.some((value) => value > 0))}
      valueText={(value) => valueText(metric, value)}
      isTime={metric === 'time'}
    />
  );
}

function DeckNumbers({ channel, index, decks }: { channel: QuizChannel; index: DeckIndex; decks: DeckTotals[] }) {
  const [shown, setShown] = useState(PAGE);
  const titleOf = ({ id, title }: DeckTotals) => title ?? (id && index.byId.get(id)?.deck.title);
  return (
    <div>
      <h2 className="text-lg font-semibold">By quiz</h2>
      <ul className="divide-y divide-base-content/10" aria-label="By quiz">
        {decks.slice(0, shown).map((deck) => (
          <li key={deck.id ?? 'gone'} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2.5">
            <span className="min-w-40 flex-1 font-medium break-words" lang={quizLang(titleOf(deck) ?? '', channel.rule)}>
              {titleOf(deck) ?? 'Deleted quizzes'}
            </span>
            <span className="text-sm text-base-content/70 tabular-nums">
              {numberText(deck.answers)} {plural(deck.answers, 'question', 'questions')}, {(deck.seconds / deck.answers).toFixed(1)} s each
            </span>
            <span className="w-14 text-right font-semibold tabular-nums">{rightPercent(deck)}%</span>
          </li>
        ))}
      </ul>
      {decks.length > shown && (
        <div className="pt-2 text-center">
          <Button size="sm" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
