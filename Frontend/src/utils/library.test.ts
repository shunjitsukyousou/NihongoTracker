import { describe, expect, it } from 'vitest';
import type { IDisk, IProgram, IProgramOnDisk } from '../api/programsApi';
import {
  canLaunch, filterLibrary, hasName, libraryAddress, libraryTypes, linkKind, readLibraryAddress, sortLibrary, thereLabel,
  totalBytes, whereText, withDisk, type LibraryItem, type LibraryWhere,
} from './library';

const entry = (id: string, more: Partial<LibraryItem> = {}) => ({
  _id: id, mediaId: id, type: 'vn', logType: null, link: null, program: null, computers: [], createdAt: '',
  media: { contentId: id, type: 'vn', title: { contentTitleNative: id } },
  ...more,
}) as LibraryItem;
const program = (_id: string) => ({ _id }) as IProgram;
const onDisk = (_id: string, state: IProgramOnDisk['state'], bytes: number | null, isFinished = false) =>
  ({ _id, state, bytes, isFinished, folder: null });
const disk: IDisk = {
  programs: [onDisk('a', 'installed', 5), onDisk('b', 'missing', null, true), onDisk('c', 'installed', 9, true), onDisk('d', 'away', null)],
  totalBytes: 14,
  isCounting: false,
};
const items = withDisk([
  ...['a', 'b', 'c', 'd'].map((id) => entry(id, { program: program(id) })),
  entry('e', { computers: ['Laptop'] }),
  entry('f', { type: 'custom' }),
], disk);
const ids = (list: LibraryItem[]) => list.map(({ _id }) => _id).join('');

describe('library', () => {
  it('filters and sorts the entries', () => {
    const shown = (where: LibraryWhere) => ids(filterLibrary(items, { where, type: 'all' }));
    expect(['here', 'there', 'none', 'finished', 'missing', 'all'].map((where) => shown(where as LibraryWhere)))
      .toEqual(['abcd', 'e', 'f', 'c', 'bd', 'abcdef']);
    expect(ids(filterLibrary(items, { where: 'all', type: 'custom' }))).toBe('f');
    expect(ids(sortLibrary(items, 'size'))).toBe('cabdef');
    expect(ids(sortLibrary([...items].reverse(), 'name'))).toBe('abcdef');
    expect(libraryTypes(items, 'game')).toEqual(['vn', 'game', 'custom']);
  });

  it('says where a program is', () => {
    expect(items.map((item) => whereText(item).text)).toEqual([
      '1 KB', 'Program not found', '1 KB', 'Drive not connected', 'On Laptop', 'Not installed',
    ]);
    expect(whereText({ ...items[0], computers: ['Laptop', 'Deck'] }).text).toBe('1 KB, also on Laptop and Deck');
    expect(whereText(entry('g', { program: program('g') })).text).toBe('On this computer');
    expect(items.map(canLaunch)).toEqual([true, false, true, true, false, false]);
    expect(thereLabel(items)).toBe('Only on Laptop');
    expect(thereLabel([...items, entry('g', { computers: ['Deck'] })])).toBe('Only on other computers');
  });

  it('counts the space of a folder once', () => {
    const inFolder = (folder: string, bytes: number) => entry(folder, { folder, bytes });
    expect(totalBytes([inFolder('C:\\a', 5), inFolder('C:\\a', 5), inFolder('C:\\a\\bin', 2), inFolder('C:\\ab', 1), entry('x')])).toBe(6);
  });

  it('knows a page from a magnet', () => {
    expect(['', ' https://a.b/c?d=1 ', 'magnet:?xt=urn:btih:1', 'MAGNET:?xt=1', 'a.exe', 'file:///c:/a.exe', 'https://', 'magnet:'].map(linkKind))
      .toEqual(['none', 'page', 'magnet', 'magnet', 'wrong', 'wrong', 'wrong', 'wrong']);
  });

  it('finds an entry by its name', () => {
    const custom = entry('x', { media: { contentId: 'x', type: 'custom', title: { contentTitleNative: 'ＰＣ-98 Emulator' } } as LibraryItem['media'] });
    expect([hasName(custom, 'pc-98'), hasName(custom, ' emu '), hasName(custom, 'snes')]).toEqual([true, true, false]);
  });

  it('keeps the filters in the address', () => {
    const address = 'q=a&where=there&type=custom&order=size&view=list';
    expect(libraryAddress(readLibraryAddress(new URLSearchParams(address)))).toBe(address);
    expect(libraryAddress(readLibraryAddress(new URLSearchParams('where=x&order=y&type=z')))).toBe('');
  });
});
