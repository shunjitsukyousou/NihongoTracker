import { Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { IMediaDocument } from '../../types';
import { comparePath } from '../../utils/titleKeys';
import { buttonClass } from '../ui/buttons';

/** Opens the page that puts these titles beside each other. */
export default function CompareLink({ titles }: { titles: Pick<IMediaDocument, 'type' | 'contentId'>[] }) {
  if (titles.length < 2) return null;
  return (
    <Link to={comparePath(titles)} className={buttonClass({ size: 'sm', appearance: 'outline' })}>
      <Scale className="h-4 w-4" />
      Compare
    </Link>
  );
}
