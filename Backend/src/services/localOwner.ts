import { randomBytes } from 'node:crypto';
import User from '../models/user.model.js';
import { indexUser } from './meilisearch/userIndex.js';

export const DEFAULT_LOCAL_USERNAME = 'learner';

let ownerId: string | null = null;
let resolving: Promise<string> | null = null;

type OwnerEnv = NodeJS.ProcessEnv;

async function findOwnerId(env: OwnerEnv): Promise<string | null> {
  const configured = env.LOCAL_USERNAME?.trim();
  if (configured) {
    const user = await User.findOne({ username: configured })
      .collation({ locale: 'en', strength: 2 })
      .select('_id');
    if (user) return user._id.toString();
    return null;
  }
  const admin = await User.findOne({ roles: 'admin' })
    .sort({ createdAt: 1, _id: 1 })
    .select('_id');
  if (admin) return admin._id.toString();
  const oldest = await User.findOne().sort({ createdAt: 1, _id: 1 }).select('_id');
  return oldest ? oldest._id.toString() : null;
}

async function createOwner(env: OwnerEnv): Promise<string> {
  const username = env.LOCAL_USERNAME?.trim() || DEFAULT_LOCAL_USERNAME;
  // Nobody signs in, so the password only satisfies the schema.
  const user = await User.create({
    username,
    password: randomBytes(32).toString('hex'),
    roles: ['user', 'admin'],
    verified: false,
  });
  indexUser(user);
  return user._id.toString();
}

/**
 * Returns the ID of the account that every request uses.
 * The app has no sign-in, so this account is the owner of all data.
 */
export async function getLocalOwnerId(
  env: OwnerEnv = process.env
): Promise<string> {
  if (ownerId && (await User.exists({ _id: ownerId }))) return ownerId;
  if (!resolving) {
    resolving = (async () => {
      const id = (await findOwnerId(env)) ?? (await createOwner(env));
      ownerId = id;
      return id;
    })().finally(() => {
      resolving = null;
    });
  }
  return resolving;
}

export function resetLocalOwnerCache() {
  ownerId = null;
}
