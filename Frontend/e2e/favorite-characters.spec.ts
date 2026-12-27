import { addLog, expect, test } from './test';

const character = (number: number, role: string) => ({
  characterId: `ac${number}`, name: `Neko ${number}`, original: `猫${number}号`, image: null, isAdultImage: false, role, spoiler: 0,
  description: '[spoiler]Secret[/spoiler] cat', age: '17', height: null, birthMonth: 3, birthDay: 9, bloodType: null,
});

test('pins a character and arranges the pins on the profile', async ({ page, request }) => {
  await addLog(request, { type: 'anime', episodes: 1, mediaId: '1', mediaData: { contentTitleNative: '猫物語' } });
  // The tests have no internet, so the page answers for AniList.
  type Pin = { characterId: string; note?: string };
  let pins: Pin[] = [];
  const pin = (number: number) => ({ ...character(number, 'primary'), mediaId: '1', mediaType: 'anime', addedAt: '', media: null });
  await page.route('**/api/media/anime/1/characters', (route) => route.fulfill({ json: [character(1, 'primary'), character(2, 'side')] }));
  await page.route('**/api/media/anime/1/characters/*/favorite', (route) => {
    pins = [...pins, pin(Number(route.request().url().match(/ac(\d)/)![1]))];
    return route.fulfill({ json: pins });
  });
  await page.route('**/api/users/favorite-characters', (route) => {
    if (route.request().method() === 'PATCH') {
      const { characters } = route.request().postDataJSON() as { characters: Pin[] };
      pins = characters.map(({ characterId, note }) => ({ ...pins.find((saved) => saved.characterId === characterId)!, note }));
    }
    return route.fulfill({ json: pins });
  });

  const dialogOf = (name: string) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name }) });
  await page.goto('/anime/1');
  await page.getByRole('link', { name: 'Characters' }).click();
  for (const name of ['Neko 1', 'Neko 2']) {
    await page.getByRole('button', { name }).click();
    const dialog = dialogOf(name);
    await dialog.getByRole('button', { name: 'Pin to profile' }).click();
    await expect(dialog.getByRole('button', { name: 'Remove from profile' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).first().click();
  }

  await page.goto('/user/learner');
  const card = page.getByRole('region', { name: 'Favorite characters' });
  await expect(card.getByRole('link')).toHaveCount(2);
  await card.getByRole('button', { name: 'Edit', exact: true }).click();
  await card.getByRole('button', { name: 'Remove favorite' }).first().click();
  await card.getByRole('button', { name: 'Edit note' }).click();
  await page.getByPlaceholder('Why a favorite?').fill('Best cat');
  await page.getByRole('button', { name: 'Save note' }).click();
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card.getByRole('link')).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'View note and info' })).toBeVisible();

  // A press on a pin opens the character.
  await card.getByRole('link').click();
  await expect(dialogOf('Neko 2')).toBeVisible();
});
