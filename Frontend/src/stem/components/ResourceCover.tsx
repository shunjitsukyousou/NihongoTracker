import { useState } from 'react';
import {
  Book,
  CirclePlay,
  FileText,
  GraduationCap,
  Library,
  ListChecks,
  Presentation,
  ScrollText,
  type LucideIcon,
} from 'lucide-react';
import OfflineImage from '../../components/OfflineImage';
import type { ResourceKind } from '../types';

const KIND_ICONS: Record<ResourceKind, LucideIcon> = {
  textbook: Book,
  course: GraduationCap,
  'lecture-series': Presentation,
  'problem-set': ListChecks,
  'past-exam': ScrollText,
  video: CirclePlay,
  paper: FileText,
  other: Library,
};

/** The cover, or an icon of the kind when there is no cover or it does not load. */
export default function ResourceCover({
  kind,
  image,
  className,
}: {
  kind: ResourceKind;
  image: string | null;
  className: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const Icon = KIND_ICONS[kind];
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-field bg-base-300/60 ${className}`}>
      {image && failed !== image ? (
        <OfflineImage
          src={image}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setFailed(image)}
        />
      ) : (
        <Icon className="h-6 w-6 text-base-content/60" aria-hidden="true" />
      )}
    </div>
  );
}
