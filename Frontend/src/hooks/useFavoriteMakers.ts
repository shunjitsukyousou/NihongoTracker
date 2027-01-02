import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { addFavoriteMakerFn, arrangeMakersFn, getFavoriteMakersFn, removeFavoriteMakerFn } from '../api/makersApi';
import type { IFavoriteMaker } from '../types';
import { getApiErrorMessage } from '../utils/apiError';

const QUERY_KEY = ['favoriteMakers'];

/** The favorite people and studios of the owner, with their changes. */
export function useFavoriteMakers() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: getFavoriteMakersFn, staleTime: 60_000 });
  const changes = {
    onSuccess: (makers: IFavoriteMaker[]) => queryClient.setQueryData(QUERY_KEY, makers),
    onError: (error: unknown) => toast.error(getApiErrorMessage(error)),
  };
  const add = useMutation({ mutationFn: addFavoriteMakerFn, ...changes });
  const remove = useMutation({ mutationFn: removeFavoriteMakerFn, ...changes });
  const arrange = useMutation({ mutationFn: arrangeMakersFn, ...changes });
  return { query, add, remove, arrange };
}
