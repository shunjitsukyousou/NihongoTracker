import { BookOpen } from 'lucide-react';
import Button from '../../components/ui/Button';
import { useLessons } from '../lessonContext';

interface LessonButtonProps {
  deckId: string;
  /** The name of the quiz, for a button with only the icon. */
  title?: string;
}

/** Opens the lesson of a quiz. It shows only when there is one. */
export default function LessonButton({ deckId, title }: LessonButtonProps) {
  const { has, open } = useLessons();
  if (!has([deckId])) return null;
  const icon = <BookOpen className="h-4 w-4" />;
  return title ? (
    <Button size="sm" appearance="ghost" shape="square" aria-label={`Lesson of ${title}`} title="Lesson" onClick={() => open([deckId])}>
      {icon}
    </Button>
  ) : (
    <Button size="sm" onClick={() => open([deckId])}>
      {icon}
      Lesson
    </Button>
  );
}
