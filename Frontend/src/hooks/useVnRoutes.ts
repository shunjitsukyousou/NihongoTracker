import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  createVnEndingFn,
  createVnRouteFn,
  deleteVnEndingFn,
  deleteVnRouteFn,
  getVnEndingsFn,
  getVnRoutesFn,
  setVnRouteCompletionFn,
  setVnRouteOrderFn,
  updateVnRouteFn,
} from '../api/vnRoutesApi';
import { getApiErrorMessage } from '../utils/apiError';
import type {
  ICreateVnEndingPayload,
  ICreateVnRoutePayload,
  IVnRoute,
  IVnRoutesResponse,
  VnRouteType,
} from '../types';

export const VN_ROUTE_TYPES: VnRouteType[] = ['common', 'main', 'true', 'side', 'bonus', 'other'];
export const VN_SPOILER_LEVELS = [0, 1, 2] as const;

export const VN_ROUTE_BADGE: Record<VnRouteType, string> = {
  common: 'badge badge-neutral badge-sm',
  main: 'badge badge-primary badge-sm',
  true: 'badge badge-secondary badge-sm',
  side: 'badge badge-accent badge-sm',
  bonus: 'badge badge-info badge-sm',
  other: 'badge badge-ghost badge-sm',
};

/** Characters and routes of one VN, with the route actions. */
export function useVnRoutes(mediaId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ['vnRoutes', mediaId];

  const query = useQuery({
    queryKey,
    queryFn: () => getVnRoutesFn(mediaId as string),
    enabled: Boolean(mediaId),
    staleTime: 60_000,
  });

  const onError = (error: unknown) => toast.error(getApiErrorMessage(error));
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const create = useMutation({
    mutationFn: (payload: ICreateVnRoutePayload) =>
      createVnRouteFn(mediaId as string, payload),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
    onError,
  });

  const update = useMutation({
    mutationFn: ({
      route,
      changes,
    }: {
      route: IVnRoute;
      changes: { name?: string; type?: VnRouteType; spoiler?: number };
    }) => updateVnRouteFn(route._id, changes),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
    onError,
  });

  const toggleCompletion = useMutation({
    mutationFn: (route: IVnRoute) =>
      setVnRouteCompletionFn(route._id, !route.completedByMe),
    onSuccess: refresh,
    onError,
  });

  const remove = useMutation({
    mutationFn: (route: IVnRoute) => deleteVnRouteFn(route._id),
    onSuccess: refresh,
    onError,
  });

  const reorder = useMutation({
    mutationFn: (routes: IVnRoute[]) => setVnRouteOrderFn(mediaId as string, routes.map((route) => route._id)),
    // The rows stay at their new places while the server saves them.
    onMutate: (routes) =>
      queryClient.setQueryData<IVnRoutesResponse>(queryKey, (current) => current && { ...current, routes }),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
    onError: (error) => {
      onError(error);
      void refresh();
    },
  });

  return { query, create, update, toggleCompletion, remove, reorder };
}

export type VnRouteActions = ReturnType<typeof useVnRoutes>;

/** Endings of one VN, grouped by character, with their actions. */
export function useVnEndings(mediaId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ['vnEndings', mediaId];

  const query = useQuery({
    queryKey,
    queryFn: () => getVnEndingsFn(mediaId as string),
    enabled: Boolean(mediaId),
    staleTime: 5 * 60_000,
  });

  const onError = (error: unknown) => toast.error(getApiErrorMessage(error));
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const create = useMutation({
    mutationFn: (payload: ICreateVnEndingPayload) =>
      createVnEndingFn(mediaId as string, payload),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
    onError,
  });

  const remove = useMutation({
    mutationFn: (endingId: string) => deleteVnEndingFn(endingId),
    onSuccess: refresh,
    onError,
  });

  return { query, create, remove };
}

export type VnEndingActions = ReturnType<typeof useVnEndings>;
