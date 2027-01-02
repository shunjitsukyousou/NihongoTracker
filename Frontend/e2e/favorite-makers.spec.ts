import { addLog, expect, test } from './test';

const work = (contentId: string, name: string, more: object) => ({
  contentId, type: 'vn', title: { contentTitleNative: name }, contentImage: null, coverImage: null,
  isAdult: false, isAdultImage: false, originalLanguage: 'ja', year: 2012, roles: ['Writer'], characters: [], ...more,
});
const MAKERS = {
  s5: { makerId: 's5', name: 'Neko Tarou', original: '猫太郎', roles: ['Writer'], titles: [work('v1', '猫の夜', {}), work('v2', '犬の夜', {})] },
  s7: { makerId: 's7', name: 'Inu Hana', original: '犬花', roles: ['Voice actor'], titles: [work('v1', '猫の夜', { roles: ['Voice actor'], characters: ['黒猫'] })] },
  p1: { makerId: 'p1', name: 'Neko Soft', original: null, roles: ['Developer'], titles: [work('v1', '猫の夜', { roles: [] })] },
};
type Id = keyof typeof MAKERS;
const idOf = (url: string) => url.match(/makers\/(\w+)\//)![1] as Id;

test('adds people and a studio from the page of a title, and arranges them on the profile', async ({ page, request }) => {
  await addLog(request, { type: 'vn', time: 60, mediaId: 'v1', mediaData: { contentTitleNative: '猫の夜' } });
  // The tests have no internet, so the page answers for VNDB.
  type Favorite = (typeof MAKERS)[Id] & { addedAt: string; note?: string };
  let favorites: Favorite[] = [];
  const ref = (id: Id) => ({ id, name: MAKERS[id].name, original: MAKERS[id].original });
  const facts = {
    score: null, votes: null, format: null, status: null, season: null, year: 2012, source: null, minutes: null, genres: [], tags: [],
    makers: [ref('p1')], writers: [ref('s5')], directors: [], musicians: [{ id: 's8', name: 'Tori' }], singers: [{ id: 's9', name: 'Uta' }], voices: [ref('s7')],
  };
  await page.route('**/api/media/vn/v1/related', (route) => route.fulfill({ json: { facts, relations: [], recommendations: [] } }));
  await page.route('**/api/makers/*/preview', (route) => route.fulfill({ json: MAKERS[idOf(route.request().url())] }));
  await page.route('**/api/makers/*/favorite', (route) => {
    const id = idOf(route.request().url());
    const others = favorites.filter(({ makerId }) => makerId !== id);
    favorites = route.request().method() === 'PUT' ? [...others, { ...MAKERS[id], addedAt: '' }] : others;
    return route.fulfill({ json: favorites });
  });
  await page.route('**/api/users/favorite-makers', (route) => {
    if (route.request().method() === 'PATCH') {
      const { makers } = route.request().postDataJSON() as { makers: { makerId: string; note?: string }[] };
      favorites = makers.map(({ makerId, note }) => ({ ...favorites.find((saved) => saved.makerId === makerId)!, note }));
    }
    return route.fulfill({ json: favorites });
  });
  await page.route('**/api/makers/s5?page=1', (route) => route.fulfill({ json: { ...MAKERS.s5, hasMore: false } }));

  await page.goto('/vn/v1');
  const details = page.getByLabel('Details', { exact: true });
  for (const text of ['Music', 'Tori', 'Vocals', 'Uta', 'Voice actors']) await expect(details).toContainText(text);
  for (const name of ['猫太郎', '犬花', 'Neko Soft']) {
    await details.getByRole('link', { name }).hover();
    const preview = page.getByRole('group', { name });
    await expect(preview.getByRole('link', { name: '猫の夜' })).toBeVisible();
    if (name === '犬花') await expect(preview).toContainText('黒猫');
    await preview.getByRole('button', { name: 'Add to favorites' }).click();
    await expect(preview.getByRole('button', { name: 'In favorites' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await expect(details.getByRole('link', { name }).getByRole('img', { name: 'Favorite' })).toBeVisible();
  }

  await page.goto('/user/learner');
  const people = page.getByRole('region', { name: 'Favorite people' });
  const studios = page.getByRole('region', { name: 'Favorite studios' });
  await expect(people.getByRole('link')).toHaveText([/猫太郎.*Writer/, /犬花.*Voice actor/]);
  await expect(studios.getByRole('link')).toHaveText([/Neko Soft.*Developer/]);
  await people.getByRole('button', { name: 'Edit', exact: true }).click();
  await people.getByRole('button', { name: 'Move 犬花 up' }).click();
  await people.getByRole('button', { name: 'Edit the note of 犬花' }).click();
  await page.getByPlaceholder('Why a favorite?').fill('Best voice');
  await page.getByRole('button', { name: 'Save note' }).click();
  await people.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(people.getByRole('link')).toHaveText([/犬花/, /猫太郎/]);
  await expect(studios.getByRole('link')).toHaveCount(1);
  await people.getByRole('link', { name: '犬花' }).hover();
  await expect(page.getByRole('group', { name: '犬花' })).toContainText('Best voice');

  // The page of a person has the same button.
  await page.keyboard.press('Escape');
  await people.getByRole('link', { name: '猫太郎' }).click();
  await expect(page.getByRole('heading', { name: '猫太郎' })).toBeVisible();
  await page.getByRole('button', { name: 'In favorites' }).click();
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible();
});
