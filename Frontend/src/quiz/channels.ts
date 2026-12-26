import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getQuizDecksFn, quizKeys, type QuizDeck } from '../api/quizApi';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { useStemTopics } from '../stem/queries';
import { languageName } from '../utils/immersionLanguages';
import type { AnswerRule } from './answers';

export interface QuizChannel {
  /** The code of a language, or the ID of a STEM subject. */
  id: string;
  /** The name after the #. */
  name: string;
  rule: AnswerRule;
}

const isLanguage = (id: string) => id.length <= 3;

const channelName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '-');

export const useQuizDecks = () => useQuery({ queryKey: quizKeys.decks, queryFn: getQuizDecksFn });

/**
 * One channel for each language and each STEM subject. A channel with a quiz stays when the owner
 * stops the language or removes the subject.
 */
export function useQuizChannels(decks: QuizDeck[]) {
  const codes = useImmersionLanguages();
  const { tree, isPending } = useStemTopics();
  const channels = useMemo(() => {
    const used = decks.map(({ channel }) => channel);
    const languages = [...new Set([...codes, ...used.filter(isLanguage)])].map(
      (code): QuizChannel => ({ id: code, name: channelName(languageName(code)), rule: code }),
    );
    const subjects = tree.below(null).filter(({ archived }) => !archived).map(({ _id }) => _id);
    const stem = [...new Set([...subjects, ...used.filter((id) => !isLanguage(id))])].map(
      (id): QuizChannel => ({ id, name: channelName(tree.get(id)?.name ?? 'removed subject'), rule: 'stem' }),
    );
    return { languages, stem };
  }, [codes, decks, tree]);
  return { ...channels, isPending };
}
