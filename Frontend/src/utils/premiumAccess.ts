import type { IUser } from '../types';

type AccessUser = Pick<IUser, 'roles'> | null | undefined;

/** The owner has every feature. Older screens still call this check. */
export function hasEnthusiastAccess(user: AccessUser): boolean {
  return Boolean(user);
}
