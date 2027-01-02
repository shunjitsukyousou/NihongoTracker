import { useQuery } from '@tanstack/react-query';
import { getLibraryEntryFn, getLibraryFn } from '../api/libraryApi';
import type { IMediaDocument } from '../types';
import { useProgramStatus } from './useProgramStatus';

/** The entries of the library. `status` is null in the browser of a phone, which has no library. */
export function useLibrary() {
  const status = useProgramStatus();
  return { status, library: useQuery({ queryKey: ['programs', 'library'], queryFn: getLibraryFn, enabled: Boolean(status) }) };
}

/** The entry of a title. */
export function useTitleEntry({ type, contentId }: Pick<IMediaDocument, 'type' | 'contentId'>) {
  const status = useProgramStatus();
  const { data, isPending } = useQuery({
    queryKey: ['programs', 'library', type, contentId],
    queryFn: () => getLibraryEntryFn(type, contentId),
    enabled: Boolean(status),
  });
  return { status, entry: data ?? null, isPending };
}
