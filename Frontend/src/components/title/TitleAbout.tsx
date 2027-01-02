import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getActorsFn } from '../../api/makersApi';
import { jitenLevel } from '../../constants/jitenLevels';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useFavoriteMakers } from '../../hooks/useFavoriteMakers';
import { useRelatedTitles } from '../../hooks/useRelatedTitles';
import type { IMediaPage } from '../../types';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { isBrowsed } from '../../api/browseApi';
import { shortFact, sourceScore, titleFacts, type FactPart } from '../../utils/titleFacts';
import { titleLinks } from '../../utils/titleLinks';
import { numberWithCommas } from '../../utils/utils';
import MakerLink from '../makers/MakerLink';
import { buttonClass } from '../ui/buttons';
import TitleTags from './TitleTags';
import VnNextRoute from '../vn/VnNextRoute';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-base-content/70">{label}</dt>
      <dd className="break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

function MakerName({ makerId, name, language }: { makerId: string; name: string; language?: string | null }) {
  const favorite = useFavoriteMakers().query.data?.find((maker) => maker.makerId === makerId);
  return (
    <MakerLink makerId={makerId} name={name} favorite={favorite} lang={textLang(name, language)} className="link-hover text-primary">
      {name}
      {favorite && <Heart className="ml-1 inline size-3 fill-secondary text-secondary" role="img" aria-label="Favorite" />}
    </MakerLink>
  );
}

function FactParts({ parts, language }: { parts: FactPart[]; language?: string | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const { shown, hidden } = shortFact(parts);
  return (
    <>
      {(isOpen ? parts : shown).map(({ text, to, makerId }, index) =>
        makerId ? (
          <MakerName key={index} makerId={makerId} name={text} language={language} />
        ) : to ? (
          <Link key={index} to={to} className="link-hover text-primary">{text}</Link>
        ) : (
          text
        )
      )}
      {hidden > 0 && (
        <button type="button" className="link-hover ml-1 text-base-content/70" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? 'Show fewer' : `and ${hidden} more`}
        </button>
      )}
    </>
  );
}

/** The names, the genres, the facts, and the description of a title. */
export default function TitleAbout({ media, children }: { media: IMediaPage; children: ReactNode }) {
  const { facts, relations } = useRelatedTitles(media.type, media.contentId).data ?? {};
  // VNDB has the voice actors in the facts.
  const actors = useQuery({
    queryKey: ['actors', media.type, media.contentId],
    queryFn: () => getActorsFn(media.type, media.contentId),
    enabled: (media.type === 'anime' || media.type === 'movie') && /^\d+$/.test(media.contentId),
    staleTime: 60 * 60 * 1000,
    retry: false,
    meta: { silentError: true },
  }).data;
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
              {isBrowsed(media.type) ? (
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
        {titleFacts(media, facts, relations, actors).map(({ label: fact, parts }) => (
          <Fact key={`${media.type}:${media.contentId}:${fact}`} label={fact}>
            <FactParts parts={parts} language={media.originalLanguage} />
          </Fact>
        ))}
      </dl>

      {media.type === 'vn' && <VnNextRoute mediaId={media.contentId} />}

      <div className="text-sm sm:text-base">{children}</div>

      {tags.length > 0 && <TitleTags key={`${media.type}:${media.contentId}`} tags={tags} type={isBrowsed(media.type) ? media.type : undefined} />}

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
