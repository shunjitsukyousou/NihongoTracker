import { NavLink } from 'react-router-dom';
import { IMediaDocument } from '../types';
import { isOwnTitle } from '../utils/ownTitles';

function MediaNavbar({
  mediaType,
  mediaId,
  username,
}: {
  mediaType: IMediaDocument['type'] | undefined;
  mediaId: string | undefined;
  username: string | undefined;
}) {
  const buildPath = (section?: 'characters') => {
    return username
      ? `/${mediaType}/${mediaId}/${username}${section ? `/${section}` : ''}`
      : `/${mediaType}/${mediaId}${section ? `/${section}` : ''}`;
  };

  const activeTabClass = 'active bg-primary text-primary-content';

  // Only the visual novels of VNDB have a second tab.
  if (mediaType !== 'vn' || isOwnTitle(mediaId)) return null;

  return (
    <div className="navbar min-h-12 w-full min-w-0 overflow-x-auto bg-base-100">
      <div className="mx-auto min-w-max md:min-w-0">
        <ul className="menu menu-horizontal flex-nowrap gap-2 px-2 md:gap-5">
          <li>
            <NavLink
              to={buildPath()}
              end
              className={({ isActive }) => (isActive ? activeTabClass : '')}
            >
              Overview
            </NavLink>
          </li>
          <li>
            <NavLink
              to={buildPath('characters')}
              className={({ isActive }) => (isActive ? activeTabClass : '')}
            >
              Characters
            </NavLink>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default MediaNavbar;
