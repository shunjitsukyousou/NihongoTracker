import { Link } from 'react-router-dom';
import { useVnRoutes } from '../../hooks/useVnRoutes';
import { safeRouteLabel } from '../../utils/vnRoutes';

/** The line with the next route on the page of a VN. */
export default function VnNextRoute({ mediaId }: { mediaId: string }) {
  const { data } = useVnRoutes(mediaId).query;
  const next = data?.routes.find((route) => route._id === data.nextRouteId);
  if (!next) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="font-medium text-base-content/70 min-w-20">Next route:</span>
      <Link to="characters" className="link link-hover min-w-0 truncate">
        {safeRouteLabel(next)}
      </Link>
    </div>
  );
}
