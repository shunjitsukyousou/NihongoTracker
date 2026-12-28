import { useQuery } from '@tanstack/react-query';
import { getProgramFn } from '../api/programsApi';
import type { IMediaDocument } from '../types';
import { useProgramStatus } from './useProgramStatus';

/** The program of a title. `status` is null in the browser of a phone, which has no programs. */
export function useTitleProgram({ type, contentId }: Pick<IMediaDocument, 'type' | 'contentId'>) {
  const status = useProgramStatus();
  const { data, isPending } = useQuery({
    queryKey: ['programs', type, contentId],
    queryFn: () => getProgramFn(type, contentId),
    enabled: Boolean(status),
  });
  return { status, program: data ?? null, isPending };
}
