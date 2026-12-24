import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect } from 'react';
import { getAverageColorFn, getCurrentMediaFn } from '../api/trackerApi';
import { showCoverColors, useCoverColorsStore } from '../store/coverColors';
import { useUserDataStore } from '../store/userData';

/** Gives the app the colors of the title with the newest log that is not finished. */
export default function CoverColorsSync() {
  const username = useUserDataStore((state) => state.user?.username);
  const { isOn, hue, setHue } = useCoverColorsStore();
  const { data: titles } = useQuery({
    queryKey: ['currentMedia', username],
    queryFn: () => getCurrentMediaFn(username!),
    enabled: isOn && Boolean(username),
    staleTime: 60_000,
    meta: { silentError: true },
    retry: false,
  });
  const image = titles?.[0]?.contentImage || titles?.[0]?.coverImage;
  const { data: color } = useQuery({
    queryKey: ['averageColor', image],
    queryFn: () => getAverageColorFn(image),
    enabled: isOn && Boolean(image),
    staleTime: Infinity,
  });

  useEffect(() => {
    // Without an answer, such as without the internet, the last colors stay.
    if (titles && !image) setHue(null);
    else if (image && color) setHue(color.hue ?? null);
  }, [titles, image, color, setHue]);

  useLayoutEffect(() => showCoverColors({ isOn, hue }, document.documentElement), [isOn, hue]);

  return null;
}
