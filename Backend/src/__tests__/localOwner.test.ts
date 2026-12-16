import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LOCAL_USERNAME,
  getLocalOwnerId,
  resetLocalOwnerCache,
} from '../services/localOwner.js';

const userModel = vi.hoisted(() => ({
  findOne: vi.fn(),
  exists: vi.fn(),
  create: vi.fn(),
}));

vi.mock('../models/user.model.js', () => ({ default: userModel }));
vi.mock('../services/meilisearch/userIndex.js', () => ({ indexUser: vi.fn() }));


function query(result: unknown) {
  const chain = {
    collation: () => chain,
    sort: () => chain,
    select: () => Promise.resolve(result),
  };
  return chain;
}

describe('local owner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLocalOwnerCache();
    userModel.exists.mockResolvedValue({ _id: 'cached' });
  });

  it('uses the oldest admin when no username is configured', async () => {
    userModel.findOne.mockReturnValueOnce(query({ _id: 'admin-id' }));

    await expect(getLocalOwnerId({})).resolves.toBe('admin-id');
    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('falls back to the oldest user when there is no admin', async () => {
    userModel.findOne
      .mockReturnValueOnce(query(null))
      .mockReturnValueOnce(query({ _id: 'first-user' }));

    await expect(getLocalOwnerId({})).resolves.toBe('first-user');
  });

  it('uses LOCAL_USERNAME when it is set', async () => {
    userModel.findOne.mockReturnValueOnce(query({ _id: 'named-user' }));

    await expect(getLocalOwnerId({ LOCAL_USERNAME: 'tanuki' })).resolves.toBe(
      'named-user'
    );
    expect(userModel.findOne).toHaveBeenCalledWith({ username: 'tanuki' });
  });

  it('creates an admin owner in an empty database', async () => {
    userModel.findOne.mockReturnValue(query(null));
    userModel.create.mockResolvedValue({ _id: 'new-owner' });

    await expect(getLocalOwnerId({})).resolves.toBe('new-owner');
    expect(userModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        username: DEFAULT_LOCAL_USERNAME,
        roles: ['user', 'admin'],
      })
    );
  });

  it('keeps the owner between calls while it exists', async () => {
    userModel.findOne.mockReturnValueOnce(query({ _id: 'admin-id' }));

    await getLocalOwnerId({});
    await expect(getLocalOwnerId({})).resolves.toBe('admin-id');
    expect(userModel.findOne).toHaveBeenCalledTimes(1);
  });

  it('finds the owner again after the cached account is deleted', async () => {
    userModel.findOne
      .mockReturnValueOnce(query({ _id: 'old-owner' }))
      .mockReturnValueOnce(query({ _id: 'next-owner' }));

    await getLocalOwnerId({});
    userModel.exists.mockResolvedValueOnce(null);

    await expect(getLocalOwnerId({})).resolves.toBe('next-owner');
  });
});
