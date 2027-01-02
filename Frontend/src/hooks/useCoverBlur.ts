import { useUserDataStore } from '../store/userData';
import { hasAdultCover } from '../utils/adultCover';

/** Decides if a cover needs the blur, from its mark and the setting of the owner. */
export function useCoverBlur(): typeof hasAdultCover {
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  return (media, type) => blurAdult && hasAdultCover(media, type);
}
