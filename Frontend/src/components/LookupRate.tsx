import { TrendingDown, TrendingUp } from 'lucide-react';
import type { ILog } from '../types';
import { lookupRates } from '../utils/lookups';
import NumberTile from './title/NumberTile';

const shown = (rate: number) => rate.toLocaleString('en', { maximumFractionDigits: 1 });

/** How often the owner looks words up in a title. It shows nothing without a count. */
export default function LookupRate({ logs }: { logs: ILog[] }) {
  const rates = lookupRates(logs);
  if (!rates) return null;
  const { rate, halves } = rates;
  const isSame = halves && shown(halves.first) === shown(halves.second);
  const Trend = halves && halves.second < halves.first ? TrendingDown : TrendingUp;

  return (
    <NumberTile label="Lookups" value={shown(rate)}>
      per 1,000 characters
      {halves && (
        <p className="mt-1">
          {!isSame && <Trend className="mr-1 inline size-3.5" aria-hidden="true" />}
          {isSame
            ? 'The same in both halves of your reading'
            : `${shown(halves.first)} in the first half of your reading, ${shown(halves.second)} in the second`}
        </p>
      )}
    </NumberTile>
  );
}
