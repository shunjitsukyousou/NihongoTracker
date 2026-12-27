import api from './axiosConfig';

export interface ISavedLine {
  _id: string;
  text: string;
  note: string;
  /** The name of a picture of the title. Null without one, or when another computer has it. */
  picture: string | null;
  language: string | null;
  createdAt: string;
}

/** An empty picture takes it off the line. */
export type SavedLineInput = Partial<{ text: string; note: string; picture: string }>;

const place = (type: string, id: string) => `saved-lines/title/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;

/** Newest first. */
export async function getSavedLinesFn(type: string, id: string) {
  const { data } = await api.get<ISavedLine[]>(place(type, id));
  return data;
}

/** The newest lines that the texthooker read in the title. */
export async function getTexthookerLinesFn(type: string, id: string) {
  const { data } = await api.get<{ id: string; text: string }[]>(`${place(type, id)}/texthooker`);
  return data;
}

export async function addSavedLineFn(type: string, id: string, line: SavedLineInput) {
  const { data } = await api.post<ISavedLine>(place(type, id), line);
  return data;
}

export async function updateSavedLineFn(line: string, changes: SavedLineInput) {
  const { data } = await api.patch<ISavedLine>(`saved-lines/${line}`, changes);
  return data;
}

export async function deleteSavedLineFn(line: string) {
  await api.delete(`saved-lines/${line}`);
}
