import type { ILog } from '../types';
import api from './axiosConfig';

/** The log at the top of the profile. */
export const getPinnedLogFn = async () => (await api.get<ILog | null>('pinned-log')).data;

/** Pins a log. A new pin replaces the one before. */
export const pinLogFn = (id: string) => api.put(`pinned-log/${id}`);

export const unpinLogFn = () => api.delete('pinned-log');
