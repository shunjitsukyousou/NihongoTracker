import { useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { jitenLevel } from '../../constants/jitenLevels';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useRelatedTitles } from '../../hooks/useRelatedTitles';
import type { IMediaPage } from '../../types';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { sourceScore, titleFacts } from '../../utils/titleFacts';
import { titleLinks } from '../../utils/titleLinks';
import { numberWithCommas } from '../../utils/utils';
import Button from '../ui/Button';
import { buttonClass } from '../ui/buttons';
import VnNextRoute from '../vn/VnNextRoute';

/** The types that Browse can filter by genre. */
const BROWSED = ['anime', 'manga', 'light-novel', 'vn', 'movie'];
const FIRST_TAGS = 10;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-base-content/70">{label}</dt>
      <dd className="break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

/** The names, the genres, the facts, and the description of a title. */
export default function TitleAbout({ media, children }: { media: IMediaPage; children: ReactNode }) {
  const [showsAllTags, setShowsAllTags] = useState(false);
  const facts = useRelatedTitles(media.type, media.contentId).data?.facts;
  const { label, icon: Icon } = mediaTypeConfig(media.type);
  const name = getMediaDisplayTitle(media);
  const { contentTitleRomaji, contentTitleEnglish } = media.title;
  const otherNames = [...new Set([contentTitleRomaji, contentTitleEnglish])].filter((other) => other && other !== name);
  const genres = media.genres?.length ? media.genres : (facts?.genres ?? []);
  const tags = facts?.tags ?? [];
  const level = jitenLevel(media.jiten?.mainDeck.difficulty);
  const score = sourceScore(facts);
  const links = titleLinks(media);

  return (
    <div className="space-y-4">
      <div>
        <p className="flex items-center gap-1.5 text-sm text-base-content/70">
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </p>
        <h1 className="break-words text-xl font-bold sm:text-3xl" lang={titleLang(media)}>{name}</h1>
        {otherNames.length > 0 && <p className="mt-1 break-words text-sm text-base-content/70">{otherNames.join(' · ')}</p>}
      </div>

      {genres.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Genres">
          {genres.map((genre) => (
            <li key={genre}>
              {BROWSED.includes(media.type) ? (
                <Link
                  to={`/browse?${new URLSearchParams({ types: media.type, genres: genre })}`}
                  className="badge badge-primary hover:underline"
                >
                  {genre}
                </Link>
              ) : (
                <span className="badge badge-primary">{genre}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <dl className="surface-muted grid grid-cols-2 gap-x-4 gap-y-3 p-4 empty:hidden sm:grid-cols-3 xl:grid-cols-5" aria-label="Details">
        {score && (
          <Fact label={media.type === 'vn' ? 'VNDB score' : 'AniList score'}>
            {score}
            {facts?.votes ? <span className="font-normal text-base-content/70">{` (${numberWithCommas(facts.votes)} votes)`}</span> : null}
          </Fact>
        )}
        {level && (
          <Fact label="Difficulty">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ backgroundColor: level.color }} />
              {level.name}
            </span>
          </Fact>
        )}
        {titleFacts(media, facts).map((fact) => <Fact key={fact.label} label={fact.label}>{fact.value}</Fact>)}
      </dl>

      {media.type === 'vn' && <VnNextRoute mediaId={media.contentId} />}

      <div className="text-sm sm:text-base">{children}</div>

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <ul className="contents" aria-label="Tags">
            {(showsAllTags ? tags : tags.slice(0, FIRST_TAGS)).map((tag) => (
              <li key={tag} className="badge badge-outline badge-sm">{tag}</li>
            ))}
          </ul>
          {tags.length > FIRST_TAGS && (
            <Button size="xs" appearance="ghost" aria-expanded={showsAllTags} onClick={() => setShowsAllTags((value) => !value)}>
              {showsAllTags ? 'Show fewer' : `Show all ${tags.length} tags`}
            </Button>
          )}
        </div>
      )}

      {links.length > 0 && (
        <nav className="flex flex-wrap gap-2" aria-label="External links">
          {links.map(({ name: site, url }) => (
            <a key={site} className={buttonClass({ appearance: 'outline', size: 'sm' })} href={url} target="_blank" rel="noopener noreferrer">
              {site}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
