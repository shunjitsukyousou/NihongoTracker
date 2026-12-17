import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { createLog } from '../controllers/logs.controller.js';
import { getMedia } from '../controllers/media.controller.js';

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  upsert: vi.fn(),
  create: vi.fn(),
  vndb: vi.fn(),
  logs: vi.fn(),
}));

vi.mock('../models/media.model.js', () => ({
  MediaBase: {
    findOne: mocks.findOne,
    findOneAndUpdate: mocks.upsert,
    create: mocks.create,
  },
}));
vi.mock('../models/log.model.js', () => ({
  default: class {
    constructor(log: unknown) {
      mocks.logs(log);
    }

    // Stop here. These tests check only the media.
    save = vi.fn().mockRejectedValue(new Error('stop'));
  },
}));
vi.mock('../services/searchVndb.js', () => ({
  searchVndb: vi.fn(),
  getVndbVns: mocks.vndb,
}));
vi.mock('../services/jiten.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/jiten.js')>()),
  fetchJitenDetail: vi.fn().mockResolvedValue(null),
  fetchJitenDifficulty: vi.fn().mockResolvedValue(null),
}));

const vn = (contentId: string) => ({
  contentId,
  type: 'vn',
  title: { contentTitleNative: 'クラナド' },
  isAdult: true,
});

function response() {
  const res = {
    locals: { user: { _id: new Types.ObjectId() } },
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  return res as unknown as Response & { json: ReturnType<typeof vi.fn> };
}

describe('media storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findOne.mockResolvedValue(null);
    mocks.upsert.mockImplementation(async (_filter, update) => update.$setOnInsert);
  });

  it('shows a media page without storing the media', async () => {
    mocks.vndb.mockResolvedValue([vn('v10')]);
    const res = response();
    await getMedia(
      { params: { mediaType: 'vn', contentId: 'v10' }, query: {} } as unknown as Request,
      res,
      vi.fn()
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ contentId: 'v10', mediaStatus: null })
    );
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('answers 404 for media that no source knows', async () => {
    mocks.vndb.mockResolvedValue([]);
    const res = response();
    await getMedia(
      { params: { mediaType: 'vn', contentId: 'v11' }, query: {} } as unknown as Request,
      res,
      vi.fn()
    );
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('stores the media when the user logs it', async () => {
    mocks.vndb.mockResolvedValue([vn('v12')]);
    await createLog(
      { get: () => undefined, body: { type: 'vn', mediaId: 'v12', time: 30 } } as unknown as Request,
      response(),
      vi.fn()
    );
    expect(mocks.upsert).toHaveBeenCalledOnce();
    expect(mocks.logs).toHaveBeenCalledWith(
      expect.objectContaining({ mediaId: 'v12', isAdult: true })
    );
  });

  it('stores the details from the client when the live source fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.vndb.mockRejectedValue(new Error('offline'));
    mocks.create.mockResolvedValue(vn('v13'));
    await createLog(
      {
        get: () => undefined,
        body: {
          type: 'vn',
          mediaId: 'v13',
          time: 30,
          mediaData: { contentTitleNative: 'クラナド' },
        },
      } as unknown as Request,
      response(),
      vi.fn()
    );
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.logs).toHaveBeenCalledWith(expect.objectContaining({ mediaId: 'v13' }));
  });
});
