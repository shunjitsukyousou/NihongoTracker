import { BookSearch, TrendingDown, TrendingUp } from 'lucide-react';
import type { ILog } from '../types';
import { lookupRates } from '../utils/lookups';

const shown = (rate: number) => rate.toLocaleString('en', { maximumFractionDigits: 1 });

/** How often the owner looks words up in a title. It shows nothing without a count. */
export default function LookupRate({ logs }: { logs: ILog[] }) {
  const rates = lookupRates(logs);
  if (!rates) return null;
  const { rate, halves } = rates;
  const isSame = halves && shown(halves.first) === shown(halves.second);
  const Trend = halves && halves.second < halves.first ? TrendingDown : TrendingUp;

  return (
    <div className="card surface">
      <div className="card-body">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium tracking-wide text-base-content/70 uppercase">Lookups</h3>
            <p className="mt-1 text-3xl font-bold">{shown(rate)}</p>
            <p className="text-xs text-base-content/70">per 1,000 characters</p>
          </div>
          <BookSearch className="size-6 text-base-content/70" />
        </div>
        {halves && (
          <p className="flex items-center gap-1 text-sm">
            {!isSame && <Trend className="size-4 shrink-0" />}
            {isSame
              ? 'The same in both halves of your reading'
              : `${shown(halves.first)} in the first half of your reading, ${shown(halves.second)} in the second`}
          </p>
        )}
      </div>
    </div>
  );
}
