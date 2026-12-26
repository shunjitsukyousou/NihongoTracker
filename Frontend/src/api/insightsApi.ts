import api from './axiosConfig';
import type {
  IInsightsComparisonResponse,
  IInsightsDigestSettings,
  IInsightsResponse,
  ISlowDown,
} from '../types';

export async function getInsightsFn(
  compareMonths: number,
  language?: string
): Promise<IInsightsResponse> {
  const { data } = await api.get<IInsightsResponse>('/insights', {
    params: { compareMonths, language },
  });
  return data;
}

/** Null while there are not enough long sessions. */
export async function getSlowDownFn(language?: string): Promise<ISlowDown | null> {
  const { data } = await api.get<ISlowDown | null>('/insights/slow-down', { params: { language } });
  return data;
}

export async function compareInsightPeriodsFn(params: {
  aStart: string;
  aEnd: string;
  bStart: string;
  bEnd: string;
  language?: string;
}): Promise<IInsightsComparisonResponse> {
  const { data } = await api.get<IInsightsComparisonResponse>(
    '/insights/compare',
    { params }
  );
  return data;
}

export async function updateInsightsDigestFn(
  settings: Partial<IInsightsDigestSettings>
): Promise<IInsightsDigestSettings> {
  const { data } = await api.put<IInsightsDigestSettings>(
    '/insights/digest',
    settings
  );
  return data;
}
