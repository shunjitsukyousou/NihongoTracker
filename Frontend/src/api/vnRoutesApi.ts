import api from './axiosConfig';
import type {
  ICreateVnEndingPayload,
  ICreateVnRoutePayload,
  IVnEndingsResponse,
  IVnRouteCreateResponse,
  IVnRoutesResponse,
  VnRouteType,
} from '../types';

export interface VnRouteChanges {
  name?: string;
  type?: VnRouteType;
  spoiler?: number;
  after?: string[];
}

export async function getVnEndingsFn(mediaId: string): Promise<IVnEndingsResponse> {
  const { data } = await api.get<IVnEndingsResponse>(`/vn-routes/media/${mediaId}/endings`);
  return data;
}

export async function getVnRoutesFn(mediaId: string): Promise<IVnRoutesResponse> {
  const { data } = await api.get<IVnRoutesResponse>(`/vn-routes/media/${mediaId}`);
  return data;
}

export async function createVnRouteFn(
  mediaId: string,
  payload: ICreateVnRoutePayload
): Promise<IVnRouteCreateResponse> {
  const { data } = await api.post<IVnRouteCreateResponse>(
    `/vn-routes/media/${mediaId}`,
    payload
  );
  return data;
}

export async function updateVnRouteFn(
  routeId: string,
  changes: VnRouteChanges
): Promise<IVnRoutesResponse> {
  const { data } = await api.patch<IVnRoutesResponse>(`/vn-routes/${routeId}`, changes);
  return data;
}

export async function setVnRouteOrderFn(mediaId: string, routes: string[]): Promise<IVnRoutesResponse> {
  const { data } = await api.put<IVnRoutesResponse>(`/vn-routes/media/${mediaId}/order`, { routes });
  return data;
}

export async function setVnRouteCompletionFn(
  routeId: string,
  completed: boolean
): Promise<void> {
  if (completed) await api.put(`/vn-routes/${routeId}/completion`);
  else await api.delete(`/vn-routes/${routeId}/completion`);
}

export async function deleteVnRouteFn(routeId: string): Promise<void> {
  await api.delete(`/vn-routes/${routeId}`);
}

export async function createVnEndingFn(
  mediaId: string,
  payload: ICreateVnEndingPayload
): Promise<IVnEndingsResponse & { endingId: string }> {
  const { data } = await api.post<IVnEndingsResponse & { endingId: string }>(
    `/vn-routes/media/${mediaId}/endings`,
    payload
  );
  return data;
}

export async function deleteVnEndingFn(endingId: string): Promise<void> {
  await api.delete(`/vn-routes/endings/${endingId}`);
}
