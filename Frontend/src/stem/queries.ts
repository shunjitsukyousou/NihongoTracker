import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  getStemResourceFn,
  getStemResourcesFn,
  getStemTopicsFn,
} from '../api/stemApi';
import { getApiErrorMessage } from '../utils/apiError';
import { invalidateStem, stemKeys } from './queryKeys';
import { buildTopicTree } from './topicTree';

export function useStemTopics() {
  const query = useQuery({ queryKey: stemKeys.topics, queryFn: getStemTopicsFn });
  const tree = useMemo(() => buildTopicTree(query.data ?? []), [query.data]);
  return { ...query, tree };
}

export function useStemResources() {
  return useQuery({ queryKey: stemKeys.resources, queryFn: getStemResourcesFn });
}

export function useStemResource(id: string, enabled = true) {
  return useQuery({
    queryKey: stemKeys.resource(id),
    queryFn: () => getStemResourceFn(id),
    enabled,
  });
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
