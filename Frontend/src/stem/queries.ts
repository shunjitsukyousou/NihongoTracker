import { useMemo } from 'react';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  getNextSkillsFn,
  getPracticeFn,
  getSectionMatchesFn,
  getStemCardsFn,
  getStemGoalsFn,
  getStemLogsFn,
  getStemResourceFn,
  getStemResourcesFn,
  getStemSkillsFn,
  getStemTopicsFn,
  getTopicNotesFn,
  type PracticeFilter,
  type StemLogFilter,
} from '../api/stemApi';
import { getApiErrorMessage } from '../utils/apiError';
import { LOG_PAGE } from './filters';
import { invalidateStem, stemKeys } from './queryKeys';
import { buildSkillMap } from './skillMap';
import { buildTopicTree } from './topicTree';
import type { NextSkills, StemSkill } from './types';

export function useStemTopics(enabled = true) {
  const query = useQuery({ queryKey: stemKeys.topics, queryFn: getStemTopicsFn, enabled });
  const tree = useMemo(() => buildTopicTree(query.data ?? []), [query.data]);
  return { ...query, tree };
}

/** The formula cards of a topic with the topics below it, or all cards. */
export function useStemCards(topic?: string) {
  return useQuery({ queryKey: stemKeys.cards(topic), queryFn: () => getStemCardsFn(topic) });
}

/** The notes of the owner by the IDs of their topics. */
export function useTopicNotes() {
  return useQuery({ queryKey: stemKeys.notes, queryFn: getTopicNotesFn });
}

export function useStemSkills(enabled = true) {
  const query = useQuery({ queryKey: stemKeys.skills, queryFn: getStemSkillsFn, enabled });
  const map = useMemo(() => buildSkillMap(query.data ?? []), [query.data]);
  return { ...query, map };
}

/** The targets, and what to study next. */
export function useNextSkills() {
  return useQuery({ queryKey: stemKeys.nextSkills, queryFn: getNextSkillsFn });
}

export function useStemResources(enabled = true) {
  return useQuery({ queryKey: stemKeys.resources, queryFn: getStemResourcesFn, enabled });
}

export function useStemResource(id: string, enabled = true) {
  return useQuery({
    queryKey: stemKeys.resource(id),
    queryFn: () => getStemResourceFn(id),
    enabled,
  });
}

/** The skills that the names of the sections of a resource suggest. */
export function useSectionMatches(id: string) {
  return useQuery({ queryKey: stemKeys.matches(id), queryFn: () => getSectionMatchesFn(id) });
}

export function useStemGoals(enabled = true) {
  return useQuery({
    queryKey: stemKeys.goals,
    queryFn: getStemGoalsFn,
    // The day can end while the page is open.
    refetchInterval: 10 * 60_000,
    enabled,
  });
}

/** The exercises of a new practice. Each answer of the server has another choice. */
export function usePractice(filter: PracticeFilter, enabled: boolean) {
  return useQuery({
    queryKey: stemKeys.practice(filter),
    queryFn: () => getPracticeFn(filter),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** The logs of a filter in pages, newest first. */
export function useStemLogPages(filter: StemLogFilter, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: stemKeys.logPages(filter),
    queryFn: ({ pageParam }) => getStemLogsFn({ ...filter, page: pageParam, limit: LOG_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (page, pages) =>
      pages.length * LOG_PAGE < page.total ? pages.length + 1 : undefined,
    placeholderData: keepPreviousData,
    enabled,
  });
  const logs = useMemo(
    // A new log between two requests moves the others, so one log can be in two pages.
    () => [
      ...new Map(
        (query.data?.pages ?? []).flatMap((page) => page.logs).map((log) => [log._id, log]),
      ).values(),
    ],
    [query.data],
  );
  return { query, logs };
}

interface StemChangeOptions<Input, Answer> {
  onSuccess?: (answer: Answer, input: Input) => void;
  /** The form shows the error itself. */
  showsError?: boolean;
}

/** Saves a STEM change, then loads all STEM data again. An error shows in a toast. */
export function useStemChange<Input, Answer>(
  change: (input: Input) => Promise<Answer>,
  { onSuccess, showsError = false }: StemChangeOptions<Input, Answer> = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess,
    onError: (error) => {
      if (!showsError) toast.error(getApiErrorMessage(error));
    },
    // An error can mean that the data changed on another computer, so load it again too.
    onSettled: () => void invalidateStem(queryClient),
  });
}

/** Saves a change of a skill. The answer has all skills, so the marks show at once. */
export function useSkillChange<Input>(
  change: (input: Input) => Promise<StemSkill[]>,
  { onSuccess, showsError }: StemChangeOptions<Input, StemSkill[]> = {},
) {
  const queryClient = useQueryClient();
  return useStemChange(change, {
    showsError,
    onSuccess: (skills, input) => {
      queryClient.setQueryData(stemKeys.skills, skills);
      onSuccess?.(skills, input);
    },
  });
}

/** Saves a change of the targets. */
export function useTargetChange<Input>(
  change: (input: Input) => Promise<NextSkills>,
  { onSuccess, showsError }: StemChangeOptions<Input, NextSkills> = {},
) {
  const queryClient = useQueryClient();
  return useStemChange(change, {
    showsError,
    onSuccess: (next, input) => {
      queryClient.setQueryData(stemKeys.nextSkills, next);
      onSuccess?.(next, input);
    },
  });
}

/** Saves a note. The answer has all notes, so the new one shows at once. */
export function useNoteChange<Input>(
  change: (input: Input) => Promise<Record<string, string>>,
  { onSuccess, showsError }: StemChangeOptions<Input, Record<string, string>> = {},
) {
  const queryClient = useQueryClient();
  return useStemChange(change, {
    showsError,
    onSuccess: (notes, input) => {
      queryClient.setQueryData(stemKeys.notes, notes);
      onSuccess?.(notes, input);
    },
  });
}
