import { Pencil, PenLine, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import type { OwnMoment, TitleCard } from '../../types';
import { getLogTypeLabel } from '../../utils/logTypes';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { plainMentions } from '../../utils/noteMentions';
import type { ListedMoment } from '../../utils/storyChapters';
import { momentText, totalParts } from '../../utils/storyText';
import { dayText } from '../../utils/yearText';
import ActionMenu from '../ui/ActionMenu';
import { Cover } from '../wrapped/TopMedia';

interface MomentProps {
  moment: ListedMoment;
  blurAdult: boolean;
  onEdit: (moment: OwnMoment) => void;
  onRemove: (moment: OwnMoment) => void;
}

/** One moment of a month. Its form says what it is: a cover, a large number, or the words of the owner. */
export default function Moment({ moment, blurAdult, onEdit, onRemove }: MomentProps) {
  if (moment.kind === 'own')
    return <OwnWords moment={moment} blurAdult={blurAdult} onEdit={() => onEdit(moment)} onRemove={() => onRemove(moment)} />;
  const media = 'media' in moment ? moment.media : null;
  if (media) return <TitleMoment heading={momentText(moment)} day={moment.day} media={media} blurAdult={blurAdult} />;
  if (moment.kind === 'total') {
    const { amount, unit } = totalParts(moment);
    return (
      <li className="min-w-0 flex-[1_1_8.5rem] sm:flex-[1_1_13rem]">
        <p>
          <span className="block text-5xl leading-none font-extrabold tracking-tighter">{amount}</span>{' '}
          <span className="mt-2 block">{unit}</span>
        </p>
        <Day day={moment.day} />
      </li>
    );
  }
  const words = moment.kind === 'firstLog' ? plainMentions(moment.description ?? '') : '';
  return (
    <li className="min-w-0 flex-[999_1_24rem]">
      <p className="text-2xl font-bold tracking-tight">{momentText(moment)}</p>
      <p className="mt-1 font-semibold wrap-anywhere">{words || mediaTypeConfig(moment.type).label}</p>
      <Day day={moment.day} />
    </li>
  );
}

function TitleMoment({ heading, day, media, blurAdult }: { heading: string; day: string; media: TitleCard; blurAdult: boolean }) {
  return (
    <li className="surface relative isolate flex min-w-0 flex-[999_1_24rem] overflow-hidden">
      {media.contentImage && (
        // The blurred cover gives the card its color. A canvas cannot read the color of a picture from another site.
        <img
          src={media.contentImage}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-1 h-full w-full scale-150 object-cover opacity-30 blur-2xl brightness-75 saturate-150"
        />
      )}
      <Cover media={media} blurAdult={blurAdult} showsTitle isFlush className="w-28 sm:w-36" />
      <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-4 sm:px-6">
        <Day day={day} isOnCover />
        <p className="mt-1 text-xl leading-tight font-bold tracking-tight sm:text-2xl">{heading}</p>
        <TitleLink media={media} className="mt-2 font-semibold" />
        <p className="text-sm text-base-content/80">{getLogTypeLabel(media.type)}</p>
      </div>
    </li>
  );
}

interface OwnWordsProps {
  moment: OwnMoment;
  blurAdult: boolean;
  onEdit: () => void;
  onRemove: () => void;
}

function OwnWords({ moment, blurAdult, onEdit, onRemove }: OwnWordsProps) {
  const { media } = moment;
  return (
    <li className="flex min-w-0 flex-[1_1_100%] items-start gap-4">
      {media && <Cover media={media} blurAdult={blurAdult} showsTitle className="w-16 sm:w-20" />}
      <div className="min-w-0 flex-1">
        <p
          className="max-w-3xl text-2xl leading-snug font-semibold tracking-tight wrap-anywhere whitespace-pre-line sm:text-3xl"
          lang={textLang(moment.text, moment.language)}
        >
          {moment.text}
        </p>
        {media && <TitleLink media={media} className="mt-1 inline-block" />}
        <p className="mt-2 flex items-center gap-2 text-sm text-base-content/70">
          <PenLine className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <time dateTime={moment.day}>{dayText(moment.day)}</time>, written by you
          </span>
        </p>
      </div>
      <ActionMenu
        label="Actions for this moment"
        actions={[
          { label: 'Edit', icon: Pencil, onSelect: onEdit },
          { label: 'Delete', icon: Trash2, destructive: true, onSelect: onRemove },
        ]}
      />
    </li>
  );
}

function TitleLink({ media, className }: { media: TitleCard; className: string }) {
  return (
    <Link to={`/${media.type}/${media.mediaId}`} className={`link link-hover wrap-anywhere ${className}`} lang={titleLang(media)}>
      {getMediaDisplayTitle(media, media.mediaId)}
    </Link>
  );
}

function Day({ day, isOnCover = false }: { day: string; isOnCover?: boolean }) {
  return (
    <time dateTime={day} className={isOnCover ? 'block text-sm text-base-content/80' : 'mt-0.5 block text-sm text-base-content/70'}>
      {dayText(day)}
    </time>
  );
}
