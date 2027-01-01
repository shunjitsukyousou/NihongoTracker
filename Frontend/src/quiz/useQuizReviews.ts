import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getQuizReviewsFn, quizKeys, type QuizReview } from '../api/quizApi';
import { useToday } from '../hooks/useToday';
import { dueQuizzes } from './reviews';

const NONE: QuizReview[] = [];

/** Where the owner is with the quizzes of the app, and the ones to review today in all channels. */
export function useQuizReviews() {
  const { today } = useToday();
  const { data: reviews = NONE } = useQuery({ queryKey: quizKeys.reviews, queryFn: getQuizReviewsFn });
  return useMemo(
    () => ({ today, byId: new Map(reviews.map((review) => [review.deckId, review])), due: dueQuizzes(reviews, today) }),
    [reviews, today],
  );
}
