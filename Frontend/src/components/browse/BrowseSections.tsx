import { useQuery } from '@tanstack/react-query';
import { browseMediaFn, type BrowseMediaType, type BrowseParams, type BrowseSort, type BrowseVoiced } from '../../api/browseApi';
import { DIFFICULTIES, type Difficulty } from '../../constants/browse';
import { useStatsLanguage } from '../../store/statsLanguage';
import QueryError from '../ui/QueryError';
import { BrowseGrid, SkeletonGrid, type GridWidth } from './BrowseGrid';

interface Section {
  title: string;
  sort: BrowseSort;
  difficulty?: Difficulty;
}

const SECTIONS: Section[] = [
  { title: 'Trending now', sort: 'trending' },
  { title: 'Popular this year', sort: 'popular' },
  { title: 'Top rated', sort: 'rated' },
  { title: 'Beginner friendly', sort: 'popular', difficulty: 'beginner' },
];
/** The titles of one row. */
const SIZES: Record<GridWidth, number> = { full: 6, beside: 5 };

interface SectionsProps {
  types: BrowseMediaType[];
  voiced?: BrowseVoiced;
  width?: GridWidth;
  onViewAll: (sort: BrowseSort, difficulty?: Difficulty) => void;
}

function BrowseSection({ section, types, voiced, width = 'full', onViewAll }: SectionsProps & { section: Section }) {
  const language = useStatsLanguage();
  const limit = SIZES[width];
  const params: BrowseParams = {
    types,
    language,
    voiced,
    sort: section.sort,
    limit,
    ...(section.difficulty ? DIFFICULTIES[section.difficulty] : {}),
  };
  const query = useQuery({
    queryKey: ['browse', 'section', params],
    queryFn: () => browseMediaFn(params),
    staleTime: 10 * 60 * 1000,
  });

  if (query.isSuccess && query.data.items.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-base font-bold uppercase tracking-wide">{section.title}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => onViewAll(section.sort, section.difficulty)}
        >
          View all
        </button>
      </div>
      {query.isPending && <SkeletonGrid count={limit} width={width} />}
      {query.isError && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      {query.isSuccess && <BrowseGrid items={query.data.items} width={width} />}
    </section>
  );
}

/** The popular titles of the catalogue, which show before the owner chooses a filter. */
export default function BrowseSections(props: SectionsProps) {
  return SECTIONS.map((section) => <BrowseSection key={section.title} section={section} {...props} />);
}
