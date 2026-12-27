import { addLog, expect, test } from './test';

test('compares the speed of the volumes and of the titles of a series', async ({ page, request }) => {
  const read = (volume: number | undefined, chars: number) =>
    addLog(request, {
      type: 'light-novel', time: 60, chars, volume, mediaId: '9', mediaData: { contentTitleNative: '猫の旅' },
    });
  await read(1, 8000);
  await page.goto('/light-novel/9');
  const speed = page.getByRole('region', { name: 'Speed by volume' });
  await expect(page.getByRole('region', { name: 'When you read it' })).toBeVisible();
  await expect(speed).toBeHidden();
  await read(2, 10000);
  await read(undefined, 3000);
  await page.reload();
  await expect(speed).toContainText('25% faster in volume 2 than in volume 1');
  await expect(speed).toContainText('1 log without a volume, characters, or a time does not count.');

  const own = async (name: string, chars: number) => {
    const { contentId } = await (await request.post('/api/own-titles', { data: { type: 'book', name } })).json();
    await addLog(request, { type: 'book', time: 60, chars, mediaId: contentId });
    return contentId as string;
  };
  const [first, second] = [await own('猫の本一', 6000), await own('猫の本二', 9000)];
  await request.post(`/api/series/book/${first}/titles`, { data: { type: 'book', mediaId: second } });
  await page.goto(`/series/book/${first}`);
  const speeds = page.getByRole('region', { name: 'Speed of the first read' });
  await expect(speeds.getByRole('listitem')).toHaveCount(2);
  await expect(speeds.getByRole('listitem').filter({ hasText: '猫の本一' })).toContainText('6,000 per hour');
  await expect(speeds.getByRole('listitem').filter({ hasText: '猫の本二' })).toContainText('9,000 per hour');
});
