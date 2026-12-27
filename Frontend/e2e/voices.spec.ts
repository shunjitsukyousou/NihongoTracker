import { addLog, expect, test } from './test';

test('shows where the voice of an anime character was heard', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', mediaData: { contentTitleNative: '猫物語' } });
  // The tests have no internet, so the page answers for AniList.
  const character = {
    characterId: 'ac1', name: 'Neko', original: '猫', image: null, isAdultImage: false, role: 'primary', spoiler: 0,
    description: null, age: null, height: null, birthMonth: null, birthDay: null, bloodType: null,
  };
  const heard = (id: string, name: string, spoiler: number) => ({
    ...character, characterId: id, name, original: name,
    titles: [{ type: 'vn', mediaId: 'v1', title: { contentTitleNative: '雪の詩' }, isAdult: false, isAdultImage: false, originalLanguage: 'ja', spoiler }],
  });
  const voice = { id: 'as7', name: 'Koe', original: '声', others: [heard('c1', '雪', 0), heard('c2', '秘密', 2)] };
  await page.route('**/api/media/anime/1/characters', (route) => route.fulfill({ json: [character] }));
  await page.route('**/api/media/anime/1/voices', (route) => route.fulfill({ json: { ac1: [voice] } }));

  await page.goto('/anime/1');
  await page.getByRole('link', { name: 'Characters' }).click();
  await expect(page.getByText('Heard in 1 title')).toBeVisible();
  await page.getByRole('button', { name: 'Neko' }).click();
  const voices = page.getByRole('region', { name: 'Voice' });
  await expect(voices.getByText('声')).toBeVisible();
  await expect(voices.getByRole('listitem')).toHaveCount(1);
  await expect(voices.getByRole('link', { name: '雪の詩' })).toHaveAttribute('href', '/vn/v1');
});
