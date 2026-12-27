import { ChartColumn } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUserDataStore } from '../../store/userData';
import type { IMediaDocument } from '../../types';
import { titleStatsPath } from '../../utils/titleKeys';
import { buttonClass } from '../ui/buttons';

/** Opens the statistics page with only these titles. */
export default function TitleStatsLink({ titles }: { titles: Pick<IMediaDocument, 'type' | 'contentId'>[] }) {
  const username = useUserDataStore((state) => state.user?.username);
  if (!username || !titles.length) return null;
  return (
    <Link to={titleStatsPath(username, titles)} className={buttonClass({ size: 'sm', appearance: 'outline' })}>
      <ChartColumn className="h-4 w-4" />
      Statistics
    </Link>
  );
}
