import type { IHeardCharacter, ICharacterVoice } from '../types';

/** The characters that a voice actor also has, without the spoilers that the page hides. */
export function shownRoles({ others }: ICharacterVoice, showSpoilers: boolean): IHeardCharacter[] {
  return others
    .map((role) => ({ ...role, titles: role.titles.filter(({ spoiler }) => showSpoilers || !spoiler) }))
    .filter(({ titles }) => titles.length > 0);
}

/** The number of other titles in which the owner heard a character's voices. */
export function heardTitles(voices: ICharacterVoice[] | undefined, showSpoilers: boolean): number {
  const roles = (voices ?? []).flatMap((voice) => shownRoles(voice, showSpoilers));
  return new Set(roles.flatMap(({ titles }) => titles.map(({ type, mediaId }) => `${type}:${mediaId}`))).size;
}
