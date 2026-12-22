import { useQuery } from '@tanstack/react-query';
import { getLevelsFn } from '../api/levelsApi';

export function useLevels() {
  return useQuery({ queryKey: ['levels'], queryFn: getLevelsFn });
}
