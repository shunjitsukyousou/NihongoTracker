import { useQuery } from '@tanstack/react-query';
import { getStudyFn } from '../api/studyApi';

export function useStudy(enabled = true) {
  return useQuery({ queryKey: ['study'], queryFn: getStudyFn, enabled });
}
