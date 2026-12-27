import { useQuery } from '@tanstack/react-query';
import { getStemStatsFn } from '../../api/stemApi';
import { YearRows } from '../../components/stats/YearTable';
import QueryError from '../../components/ui/QueryError';
import { numberText } from '../../utils/numberText';
import { hoursText } from '../../utils/statsText';
import { partText } from '../labels';
import { stemKeys } from '../queryKeys';
import { yearSums } from '../statsReport';

/** The numbers of STEM in each year. */
export default function StemYearTable() {
  const { data, error, isFetching, refetch } = useQuery({ queryKey: stemKeys.stats({}), queryFn: () => getStemStatsFn({}) });
  if (!data)
    return error ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-64 rounded-box" />
    );
  return (
    <YearRows
      side="stem"
      columns={['Time', 'New exercises', 'Right first try']}
      years={yearSums(data.days).map(({ year, minutes, exercises, right }) => ({
        year,
        values: [hoursText(minutes), numberText(exercises), partText(right, exercises)],
      }))}
      firstDay={data.days[0]?.day ?? null}
      today={data.today}
    />
  );
}
