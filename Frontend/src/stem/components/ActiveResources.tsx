import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getStemResourceFn } from '../../api/stemApi';
import { exercisesText, lastSection } from '../resourceProgress';
import { stemKeys } from '../queryKeys';
import type { StemResource } from '../types';
import ResourceCover from './ResourceCover';

/** The active resources with the section of the newest log. The newest log comes first. */
export default function ActiveResources({ resources }: { resources: StemResource[] }) {
  return (
    <ul className="divide-y divide-base-300/60">
      {resources.map((resource) => (
        <ActiveResource key={resource._id} resource={resource} />
      ))}
    </ul>
  );
}

function ActiveResource({ resource }: { resource: StemResource }) {
  const hasSections = Boolean(resource.lastSections?.length);
  // The list has only the IDs of the sections.
  const { data: detail } = useQuery({
    queryKey: stemKeys.resource(resource._id),
    queryFn: () => getStemResourceFn(resource._id),
    enabled: hasSections,
  });
  const section = detail && lastSection(detail);
  const text = [section?.name, exercisesText((section ?? resource).exercises)].filter(Boolean);
  return (
    <li className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-base-200/60">
      <ResourceCover kind={resource.kind} image={resource.image} className="h-12 w-9" />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-medium">
          {/* The link covers the row, so the whole row opens the resource. */}
          <Link to={`/stem/resources/${resource._id}`} className="after:absolute after:inset-0">
            {resource.title}
          </Link>
        </h3>
        {text.length > 0 && (
          <p className="truncate text-sm text-base-content/70 tabular-nums">{text.join(' · ')}</p>
        )}
      </div>
      <Link
        to={`/stem/log?resource=${resource._id}`}
        className="btn btn-sm relative z-10"
        aria-label={`Log ${resource.title}`}
      >
        Log
      </Link>
    </li>
  );
}
