import { Link } from 'react-router-dom';
import type { IMediaList, IMediaListEntry } from '../../types';
import { getLogTypeLabel } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import MediaCover from '../home/MediaCover';

/** The titles of a list that fills itself. */
export default function FilledList({ list }: { list: IMediaList }) {
  const { entries = [], unknown = [], waiting = 0 } = list;
  return (
    <div className="flex flex-col gap-8">
      {entries.length > 0 ? (
        <Entries entries={entries} label="Titles" />
      ) : (
        <p className="text-base-content/70">No title of yours matches this filter.</p>
      )}
      {unknown.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">Length not known</h2>
          <p className="mb-3 text-sm text-base-content/70">
            {waiting > 0
              ? `The app still looks for the length of ${waiting} ${plural(waiting, 'title', 'titles')}.`
              : 'The app found no length for these titles, so the filter cannot check them.'}
          </p>
          <Entries entries={unknown} label="Titles without a known length" />
        </section>
      )}
    </div>
  );
}

function Entries({ entries, label }: { entries: IMediaListEntry[]; label: string }) {
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {entries.map(({ mediaType, mediaId, media, hours }) => (
        <li key={`${mediaType}:${mediaId}`}>
          <Link to={`/${mediaType}/${encodeURIComponent(mediaId)}`} className="surface flex items-center gap-3 p-3 hover:bg-base-200">
            <MediaCover type={mediaType} media={media} className="h-16 w-12" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium" lang={titleLang(media)}>{getMediaDisplayTitle(media)}</p>
              <p className="text-xs text-base-content/70">{getLogTypeLabel(mediaType)}</p>
            </div>
            {hours != null && <span className="shrink-0 text-sm text-base-content/70 tabular-nums">{hoursText(hours * 60)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
