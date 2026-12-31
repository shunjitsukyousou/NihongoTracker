import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MessageCircleQuestion } from 'lucide-react';
import { getQuizSkillsFn, quizKeys } from '../../api/quizApi';
import { BTN } from '../../components/ui/buttons';
import type { TopicTree } from '../topicTree';

/** Starts a short quiz of a skill, when a quiz trains it. */
export default function QuizLink({ id, tree }: { id: string; tree: TopicTree }) {
  const { data } = useQuery({ queryKey: quizKeys.skills, queryFn: getQuizSkillsFn });
  const subject = tree.below(null).find((topic) => tree.isBelow(id, topic._id));
  if (!subject || !data || !Object.values(data).includes(id)) return null;
  return (
    <Link to={`/quiz?channel=${subject._id}&skill=${id}`} className={BTN.action}>
      <MessageCircleQuestion className="h-4 w-4" />
      Quiz
    </Link>
  );
}
