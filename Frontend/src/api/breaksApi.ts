import api from './axiosConfig';

/** The app stopped at `at` without its normal end, while a timer ran. */
export interface ICrash {
  at: string;
  restartedAt: string;
}

export interface IBreaks {
  /** The minutes of study before the message. Null when the user wants none. */
  minutes: number | null;
  /** The study time since the last break. */
  studiedSeconds: number;
  /** The message came, and no break followed. */
  isDue: boolean;
  restingSince: string | null;
  /** Null without a crash, and after the owner answered the question about it. */
  crash: ICrash | null;
}

const post = async (path: string) => (await api.post<IBreaks>(`breaks/${path}`)).data;

export const getBreaksFn = async () => (await api.get<IBreaks>('breaks')).data;
export const startBreakFn = () => post('start');
export const endBreakFn = () => post('end');
export const forgetCrashFn = async () => (await api.delete<IBreaks>('breaks/crash')).data;
export const reportTimerFn = async (running: boolean) => (await api.put<IBreaks>('breaks/timer', { running })).data;
export const setBreakMinutesFn = async (minutes: number | null) =>
  (await api.put<IBreaks>('breaks/settings', { minutes })).data;
