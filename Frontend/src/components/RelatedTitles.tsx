import { useState, type ReactNode } from 'react';
import { GitFork, ThumbsUp, type LucideIcon } from 'lucide-react';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { useRelatedTitles } from '../hooks/useRelatedTitles';
import type { IMediaDocument, IRelatedTitle } from '../types';
import { isOwnTitle } from '../utils/ownTitles';
import { numberWithCommas } from '../utils/utils';
import Button from './ui/Button';
import QueryError from './ui/QueryError';
import TitleCard from './title/TitleCard';

/** The keys come from `Server/src/sources/`. AniList and VNDB can add new ones. */
const RELATION_LABELS: Record<string, string> = {
  source: 'Source',
  adaptation: 'Adaptation',
  original_game: 'Original game',
  prequel: 'Prequel',
  sequel: 'Sequel',
  parent: 'Parent story',
  side_story: 'Side story',
  fandisc: 'Fandisc',
  same_series: 'Same series',
  same_setting: 'Same setting',
  alternative: 'Alternative version',
  spin_off: 'Spin-off',
  summary: 'Summary',
  compilation: 'Compilation',
  contains: 'Contains',
  character: 'Shared characters',
};

/** One row on a wide screen, so the activity of the owner stays near. */
const FIRST_COUNT = 8;

function Section<T extends IRelatedTitle>({
  title,
  icon: Icon,
  source,
  items,
  note,
}: {
  title: string;
  icon: LucideIcon;
  source: string;
  items: T[];
  note: (item: T) => ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  if (items.length === 0) return null;

  return (
    <section className="card surface" aria-label={title}>
      <div className="card-body">
        <h2 className="card-title text-xl mb-2 flex items-center gap-2">
          <Icon className="w-5 h-5" />
          {title}
        </h2>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {(showAll ? items : items.slice(0, FIRST_COUNT)).map((item, index) => (
            // A source can connect the same title twice.
            <li key={`${item.type}:${item.contentId}:${index}`} className="min-w-0">
              <TitleCard item={item}>
                <p>{note(item)}</p>
                <p>{MEDIA_TYPE_LABELS[item.type]}</p>
              </TitleCard>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-xs text-base-content/70">{`From the users of ${source}.`}</p>
          {items.length > FIRST_COUNT && (
            <Button
              size="sm"
              appearance="ghost"
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? 'Show fewer' : `Show all ${items.length}`}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** The relations and recommendations that the users of AniList and VNDB added to a title. */
export default function RelatedTitles({
  type,
  contentId,
}: {
  type: IMediaDocument['type'];
  contentId: string;
}) {
  const query = useRelatedTitles(type, contentId);
  const source = type === 'vn' ? 'VNDB' : 'AniList';

  if (query.isError) {
    return (
      <section className="card surface" aria-label="Related titles">
        <QueryError
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </section>
    );
  }
  if (query.isPending) {
    // The other sources have no related titles.
    if (!['vn', 'anime', 'movie', 'manga', 'light-novel'].includes(type) || isOwnTitle(contentId)) return null;
    return <div className="skeleton h-72 w-full rounded-box" aria-hidden="true" />;
  }

  return (
    <>
      <Section
        title="Relations"
        icon={GitFork}
        source={source}
        items={query.data.relations}
        note={(item) =>
          `${RELATION_LABELS[item.relation] ?? 'Related'}${item.isUnofficial ? ' (unofficial)' : ''}`
        }
      />
      <Section
        title="Recommendations"
        icon={ThumbsUp}
        source={source}
        items={query.data.recommendations}
        note={(item) => (
          <span className="inline-flex items-center gap-1">
            <ThumbsUp className="size-3" aria-label="Votes" />
            {numberWithCommas(item.votes)}
          </span>
        )}
      />
    </>
  );
}
