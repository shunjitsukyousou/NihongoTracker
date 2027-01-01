import { useQuery } from '@tanstack/react-query';
import { getExamPlanFn, quizKeys } from '../api/quizApi';
import { useToday } from '../hooks/useToday';
import { partOn } from './plan';

/** The plan until the exam. It is active until the day of the exam. */
export function useExamPlan() {
  const { today } = useToday();
  const { data: answer } = useQuery({ queryKey: quizKeys.plan, queryFn: getExamPlanFn });
  return { answer, today, isActive: Boolean(answer?.plan && partOn(answer.plan, today)) };
}
