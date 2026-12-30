import {
  Book,
  BookOpen,
  Clapperboard,
  Ellipsis,
  GamepadDirectional,
  MessageCircleQuestionMark,
  MonitorPlay,
  Play,
  SquareStack,
  Video,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { ILog } from '../types';
import { MEDIA_TYPE_LABELS } from './labels';
import { MEDIA_TYPE_CLASSES } from './mediaColors';

type LogType = ILog['type'];

const ICONS: Record<LogType, LucideIcon> = {
  'light-novel': Book,
  reading: Book,
  anime: Play,
  vn: GamepadDirectional,
  game: GamepadDirectional,
  video: Video,
  manga: Book,
  audio: Volume2,
  movie: Clapperboard,
  'tv show': MonitorPlay,
  book: BookOpen,
  anki: SquareStack,
  quiz: MessageCircleQuestionMark,
  other: Ellipsis,
};

/** The label, the icon, and the color classes of a log or media type. */
export function mediaTypeConfig(type: LogType) {
  return {
    label: MEDIA_TYPE_LABELS[type],
    icon: ICONS[type],
    ...MEDIA_TYPE_CLASSES[type],
  };
}
