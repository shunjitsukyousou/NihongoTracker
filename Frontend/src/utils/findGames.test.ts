import { describe, expect, it } from 'vitest';
import { firstChoice, pathInFolder, repeatedTitles, type GameTitle } from './findGames';

const title = (contentId: string, contentTitleNative: string, contentTitleRomaji = ''): GameTitle => ({
  contentId, type: 'vn', title: { contentTitleNative, contentTitleRomaji }, contentImage: '', isAdult: false,
});
const game = { folder: 'D:\\Games\\Air', name: '[Key] Air', query: 'Air', programs: ['D:\\Games\\Air\\air.exe'], linked: null };
const none = new Set<string>();

describe('the games of a folder', () => {
  it('turns on only a title with the same name', () => {
    const found = [title('v1', 'Airline'), title('v2', 'ＡＩＲ')];
    expect(firstChoice(game, found, none)).toMatchObject({ isOn: true, title: { contentId: 'v2' }, program: game.programs[0] });
    expect(firstChoice(game, [title('v1', 'Airline')], none)).toMatchObject({ isOn: false, title: { contentId: 'v1' } });
    expect(firstChoice(game, [], none)).toMatchObject({ isOn: false, title: null });
    expect(firstChoice(game, [title('v3', '空', 'air')], none).isOn).toBe(true);
  });

  it('never replaces the program of a title by itself', () => {
    expect(firstChoice(game, [title('v2', 'Air')], new Set(['vn:v2'])).isOn).toBe(false);
  });

  it('finds titles that two folders have', () => {
    const choice = { isOn: true, program: 'a', title: title('v2', 'Air'), name: null };
    expect(repeatedTitles([choice, choice])).toEqual(new Set(['vn:v2']));
    expect(repeatedTitles([choice, { ...choice, isOn: false }, { ...choice, name: 'Air 2' }]).size).toBe(0);
  });

  it('shows the path in the folder', () => {
    expect(pathInFolder('D:\\Games\\Air', 'D:\\Games\\Air\\bin\\air.exe')).toBe('bin\\air.exe');
  });
});
