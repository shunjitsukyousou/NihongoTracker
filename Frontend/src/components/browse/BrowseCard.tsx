import { Star, Users } from 'lucide-react';
import type { IBrowseItem } from '../../api/browseApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { episodesText } from '../../utils/animeFilters';
import { volumesText } from '../../utils/mangaFilters';
import { plural } from '../../utils/plural';
import { vnLength } from '../../utils/vnFilters';
import TitleCard from '../title/TitleCard';

export default function BrowseCard({ item }: { item: IBrowseItem }) {
  const facts = [MEDIA_TYPE_LABELS[item.type], item.year, vnLength(item) ?? episodesText(item) ?? volumesText(item)];
  return (
    <TitleCard item={item} badge={item.jitenDifficulty !== null && `Jiten ${item.jitenDifficulty.toFixed(1)}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span>{facts.filter(Boolean).join(' · ')}</span>
        {item.rating !== null && (
          <span className="inline-flex items-center gap-0.5">
            <Star className="h-3 w-3 fill-warning text-warning" />
            {item.rating.toFixed(1)}
          </span>
        )}
        {item.readers > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            title={`${item.readers} ${plural(item.readers, 'user', 'users')} logged this in the last year`}
          >
            <Users className="h-3 w-3" />
            {item.readers}
          </span>
        )}
      </div>
    </TitleCard>
  );
}
