import { useQuery } from '@tanstack/react-query';
import { getStemReviewsFn } from '../api/stemApi';
import { useTimezone } from '../hooks/useTimezone';
import { stemKeys } from './queryKeys';
import { reviewGroups } from './reviewSession';
import { dayOf } from './studyDays';

/** The reviews that are due today. A saved answer of the phone can be some days old. */
export function useDueReviews() {
  const { timezone, dayStartHour } = useTimezone();
  const query = useQuery({ queryKey: stemKeys.reviews, queryFn: getStemReviewsFn });
  const today = dayOf(new Date(), { timezone, dayStartHour, weekStartsOn: 1 });
  const groups = reviewGroups(query.data?.exercises ?? [], today);
  return {
    query,
    today,
    groups,
    count: groups.reduce((sum, group) => sum + group.exercises.length, 0),
  };
}
