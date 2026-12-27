import api from './axiosConfig';
import type { ICharacterVoice, IFavoriteCharacter, IVnCharacter } from '../types';

const FAVORITES = '/users/favorite-characters';

export async function getCharactersFn(type: string, mediaId: string): Promise<IVnCharacter[]> {
  const { data } = await api.get<IVnCharacter[]>(`/media/${type}/${mediaId}/characters`);
  return data;
}

/** The voice actors of each character by its ID, and where the owner heard them before. */
export async function getVoicesFn(type: string, mediaId: string): Promise<Record<string, ICharacterVoice[]>> {
  const { data } = await api.get<Record<string, ICharacterVoice[]>>(`/media/${type}/${mediaId}/voices`);
  return data;
}

export async function getFavoriteCharactersFn(): Promise<IFavoriteCharacter[]> {
  const { data } = await api.get<IFavoriteCharacter[]>(FAVORITES);
  return data;
}

export async function pinCharacterFn(title: { type: string; mediaId: string }, characterId: string): Promise<IFavoriteCharacter[]> {
  const { data } = await api.put<IFavoriteCharacter[]>(
    `/media/${title.type}/${title.mediaId}/characters/${characterId}/favorite`
  );
  return data;
}

export async function unpinCharacterFn(characterId: string): Promise<IFavoriteCharacter[]> {
  const { data } = await api.delete<IFavoriteCharacter[]>(`${FAVORITES}/${characterId}`);
  return data;
}

/** Saves the order and the notes. A pin that is not in the list goes away. */
export async function arrangeCharactersFn(
  characters: Array<{ characterId: string; note?: string }>
): Promise<IFavoriteCharacter[]> {
  const { data } = await api.patch<IFavoriteCharacter[]>(FAVORITES, { characters });
  return data;
}
