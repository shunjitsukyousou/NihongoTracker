import { lazy, Suspense } from 'react';
import { useExamPlan } from '../../quiz/useExamPlan';
import HomeSection from './HomeSection';

// The card needs the quizzes of the app, which are large.
const PlanCard = lazy(() => import('../../quiz/components/PlanCard'));

/** The plan until the exam. Without a plan, nothing shows. */
export default function ExamPlan() {
  const { answer, isActive } = useExamPlan();
  if (!answer || !isActive) return null;
  return (
    <HomeSection title="Exam plan">
      <Suspense fallback={<div className="skeleton h-40 w-full" />}>
        <PlanCard />
      </Suspense>
    </HomeSection>
  );
}
