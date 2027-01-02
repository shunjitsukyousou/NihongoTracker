import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MessageCircleQuestion } from 'lucide-react';
import { getQuizSkillsFn, quizKeys } from '../../api/quizApi';
import { BTN } from '../../components/ui/buttons';
import type { QuizOrigin } from '../../quiz/commands';
import type { TopicTree } from '../topicTree';

interface QuizLinkProps {
  id: string;
  tree: TopicTree;
  /** The quiz gives one try for each question. */
  isHardcore?: boolean;
  /** Where the chat of the quiz leads back to. */
  origin?: QuizOrigin;
}

/** Starts a short quiz of a skill, when a quiz trains it. */
export default function QuizLink({ id, tree, isHardcore, origin }: QuizLinkProps) {
  const { data } = useQuery({ queryKey: quizKeys.skills, queryFn: getQuizSkillsFn });
  const subject = tree.below(null).find((topic) => tree.isBelow(id, topic._id));
  if (!subject || !data || !Object.values(data).includes(id)) return null;
  return (
    <Link to={`/quiz?channel=${subject._id}&skill=${id}${isHardcore ? '&hardcore' : ''}`} state={origin && { origin }} className={BTN.action}>
      <MessageCircleQuestion className="h-4 w-4" />
      Quiz
    </Link>
  );
}
