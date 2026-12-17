import { beforeEach, describe, expect, it, vi } from 'vitest';
import { releaseUnloggedMedia } from '../services/releaseMedia.js';

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  deleteMany: vi.fn(),
  logged: vi.fn(),
  sessions: vi.fn(),
  status: vi.fn(),
  list: vi.fn(),
  favorite: vi.fn(),
  remember: vi.fn(),
}));
vi.mock('../models/media.model.js', () => ({
  MediaBase: { find: mocks.find, deleteMany: mocks.deleteMany },
}));
vi.mock('../models/log.model.js', () => ({ default: { distinct: mocks.logged } }));
vi.mock('../models/textSession.model.js', () => ({ default: { distinct: mocks.sessions } }));
vi.mock('../models/userMediaStatus.model.js', () => ({ default: { exists: mocks.status } }));
vi.mock('../models/mediaList.model.js', () => ({ default: { exists: mocks.list } }));
vi.mock('../models/user.model.js', () => ({ default: { exists: mocks.favorite } }));
vi.mock('../services/mediaCache.js', () => ({ rememberMedia: mocks.remember }));

const vn = (contentId: string) => ({ _id: `id-${contentId}`, __v: 0, contentId, type: 'vn' });
const deletedIds = () => mocks.deleteMany.mock.calls[0]?.[0]._id.$in;

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  mocks.find.mockReturnValue({ lean: async () => [vn('v1')] });
  mocks.logged.mockResolvedValue([]);
  mocks.sessions.mockResolvedValue([]);
});

describe('release of unlogged media', () => {
  it('deletes a title without logs', async () => {
    await releaseUnloggedMedia(['v1', 'v1', null]);
    expect(mocks.find).toHaveBeenCalledWith({ contentId: { $in: ['v1'] } });
    expect(deletedIds()).toEqual(['id-v1']);
    expect(mocks.remember).not.toHaveBeenCalled();
  });

  it('keeps a title that still has a log', async () => {
    mocks.logged.mockResolvedValue(['v1']);
    await releaseUnloggedMedia(['v1']);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps a title with a texthooker session', async () => {
    mocks.sessions.mockResolvedValue(['id-v1']);
    await releaseUnloggedMedia(['v1']);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps a custom title, because no source can give it again', async () => {
    mocks.find.mockReturnValue({ lean: async () => [vn('request-abc')] });
    await releaseUnloggedMedia(['request-abc']);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it('moves a title of a list to the cache without its database fields', async () => {
    mocks.list.mockResolvedValue({ _id: 'list' });
    await releaseUnloggedMedia(['v1']);
    expect(mocks.remember).toHaveBeenCalledWith({ contentId: 'v1', type: 'vn' });
    expect(deletedIds()).toEqual(['id-v1']);
  });

  it('does nothing without IDs, and checks all titles only when asked', async () => {
    await releaseUnloggedMedia([undefined]);
    expect(mocks.find).not.toHaveBeenCalled();
    await releaseUnloggedMedia();
    expect(mocks.find).toHaveBeenCalledWith({});
  });

  it('keeps all titles while a catalogue sync is on', async () => {
    vi.stubEnv('VNDB_DUMP_SYNC_ENABLED', 'true');
    await releaseUnloggedMedia(['v1']);
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it('does not fail the deletion of a log when the cleanup fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.logged.mockRejectedValue(new Error('database'));
    await expect(releaseUnloggedMedia(['v1'])).resolves.toBeUndefined();
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });
});
