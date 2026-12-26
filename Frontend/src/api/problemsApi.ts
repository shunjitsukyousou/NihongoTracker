import api from './axiosConfig';

/** The last problems, the version, and the system, without names, folders, and keys. */
export async function getProblemReportFn() {
  return (await api.get<{ text: string }>('problems')).data.text;
}

/** Writes an error of a page to the file of the problems. The answer is the report with it. */
export async function reportPageErrorFn(message: string) {
  return (await api.post<{ text: string }>('problems', { message })).data.text;
}
