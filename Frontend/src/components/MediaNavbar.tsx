import { Link, useLocation } from 'react-router-dom';
import { IMediaDocument } from '../types';
import { useNotebook } from '../hooks/useNotebook';
import { hasCharacters } from '../utils/characters';
import { notebookOfLog } from '../utils/notebooks';

function MediaNavbar({
  mediaType,
  mediaId,
  username,
}: {
  mediaType: IMediaDocument['type'] | undefined;
  mediaId: string | undefined;
  username: string | undefined;
}) {
  const buildPath = (section?: 'characters' | 'notes') => {
    return username
      ? `/${mediaType}/${mediaId}/${username}${section ? `/${section}` : ''}`
      : `/${mediaType}/${mediaId}${section ? `/${section}` : ''}`;
  };

  // The address of a tab can have the name of the owner, or not.
  const last = useLocation().pathname.split('/').pop();
  const current = last === 'characters' || last === 'notes' ? last : undefined;
  const look = (section: typeof current) =>
    section === current ? { className: 'active bg-primary text-primary-content', 'aria-current': 'page' as const } : {};

  const hasPeople = hasCharacters(mediaType, mediaId);
  const { data: notebook } = useNotebook(notebookOfLog(mediaType, mediaId));
  if (!hasPeople && !notebook?.isOn) return null;

  return (
    <div className="navbar min-h-12 w-full min-w-0 overflow-x-auto bg-base-100">
      <div className="mx-auto min-w-max md:min-w-0">
        <ul className="menu menu-horizontal flex-nowrap gap-2 px-2 md:gap-5">
          <li>
            <Link
              to={buildPath()}
              {...look(undefined)}
            >
              Overview
            </Link>
          </li>
          {hasPeople && (
            <li>
              <Link
                to={buildPath('characters')}
                {...look('characters')}
              >
                Characters
              </Link>
            </li>
          )}
          {notebook?.isOn && (
            <li>
              <Link
                to={buildPath('notes')}
                {...look('notes')}
              >
                Notes
              </Link>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

export default MediaNavbar;
