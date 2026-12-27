import { useUserDataStore } from '../../store/userData';
import type { TimedTitle } from '../../types';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { hoursText } from '../../utils/statsText';
import { Cover } from '../wrapped/TopMedia';

/** Titles with their time. A cover opens its title. */
export default function TitleTimes({ titles, className = 'space-y-3' }: { titles: TimedTitle[]; className?: string }) {
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  return (
    <ul className={className}>
      {titles.map((title) => (
        <li key={`${title.type}:${title.mediaId}`} className="flex min-w-0 items-center gap-3">
          <Cover media={title} blurAdult={blurAdult} className="w-12" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-medium break-words" lang={titleLang(title)}>
              {getMediaDisplayTitle(title, title.mediaId)}
            </p>
            <p className="text-sm text-base-content/70">{hoursText(title.time)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
