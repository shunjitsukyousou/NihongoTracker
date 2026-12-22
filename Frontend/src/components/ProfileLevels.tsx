import { useLevels } from '../hooks/useLevels';
import { useStemTopics } from '../stem/queries';
import LevelProgress from './LevelProgress';
import QueryError from './ui/QueryError';

/** The main level, then the languages, then STEM with its subjects. */
export default function ProfileLevels() {
  const { data, isError, error, isFetching, refetch } = useLevels();
  const hasStem = Boolean(data?.stem.xp);
  const { tree } = useStemTopics(hasStem);
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-48 rounded-box" />
    );
  const { total, languages, stem } = data;
  const subjects = tree.below(null).filter(({ _id: id }) => stem.topics[id]);
  return (
    <div className="space-y-5">
      <LevelProgress title={hasStem ? 'Total' : 'Overall progress'} node={total} />
      {hasStem && <LevelProgress title="Languages" node={languages} />}
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <LevelProgress title="Listening" node={languages.listening} small />
        <LevelProgress title="Reading" node={languages.reading} small />
      </div>
      {hasStem && (
        <>
          <LevelProgress title="STEM" node={stem} />
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {subjects.map(({ _id: id, name }) => (
              <LevelProgress key={id} title={name} node={stem.topics[id]} small />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
