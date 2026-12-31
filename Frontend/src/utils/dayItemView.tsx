import { GraduationCap, Repeat } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DayItem } from '../api/studyApi';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { logTitle } from '../stem/logText';
import type { TopicTree } from '../stem/topicTree';
import type { StemLog } from '../stem/types';
import type { ILog } from '../types';
import { logLanguage } from './immersionLanguages';
import { getMediaDisplayTitle, textLang } from './mediaTitle';
import { plural } from './plural';

/** A log or a review session of a day, as a list or a chart shows it. */
export interface DayItemView {
  title: string;
  lang?: string;
  label: string;
  to?: string;
  icon: ReactNode;
  bar: string;
  fill: string;
}

function logView(log: ILog): DayItemView {
  const { media, type, description } = log;
  const label = MEDIA_TYPE_LABELS[type];
  const { icon: Icon, color, bgColor, accentColor } = mediaTypeConfig(type);
  const title = getMediaDisplayTitle(media, log.mediaTitle || description || label);
  return {
    title,
    lang: textLang(title, media?.originalLanguage || logLanguage(log)),
    label,
    to: media?.contentId ? `/${encodeURIComponent(media.type ?? type)}/${encodeURIComponent(media.contentId)}` : undefined,
    icon: <Icon className={`h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />,
    bar: accentColor,
    fill: bgColor,
  };
}

const STEM = { bar: 'bg-accent', fill: 'bg-accent/10' };

function stemView(log: StemLog, tree: TopicTree): DayItemView {
  const { resource } = log;
  return {
    ...STEM,
    title: logTitle(log, tree),
    label: 'STEM',
    to: resource && !resource.deleted ? `/stem/resources/${resource._id}` : undefined,
    icon: <GraduationCap className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />,
  };
}

export function dayItemView(item: DayItem, tree: TopicTree): DayItemView {
  if (!item.log)
    return {
      ...STEM,
      title: `${item.reviews} ${plural(item.reviews ?? 0, 'review', 'reviews')}, ${item.right} right`,
      label: 'Reviews',
      to: '/stem/reviews',
      icon: <Repeat className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />,
    };
  return item.side === 'stem' ? stemView(item.log as StemLog, tree) : logView(item.log as ILog);
}
