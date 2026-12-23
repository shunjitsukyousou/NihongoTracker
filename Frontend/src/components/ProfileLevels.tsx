import { useLevels } from '../hooks/useLevels';
import { useStemTopics } from '../stem/queries';
import { useStatsLanguage } from '../store/statsLanguage';
import { useStudyScope } from '../store/studyScope';
import { languageName } from '../utils/immersionLanguages';
import LevelProgress from './LevelProgress';
import QueryError from './ui/QueryError';

/** The main level, then the chosen sides: the languages or one language, and STEM with its subjects. */
export default function ProfileLevels() {
  const { data, isError, error, isFetching, refetch } = useLevels();
  const scope = useStudyScope();
  const language = useStatsLanguage();
  const { tree } = useStemTopics(scope !== 'languages');
  // A language that was added a moment ago can be missing until the levels load again.
  const languages = language ? data?.languages.byLanguage[language] : data?.languages;
  if (!data || !languages)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-48 rounded-box" />
    );
  const { total, stem } = data;
  const subjects = tree.below(null).filter(({ _id: id }) => stem.topics[id]);
  return (
    <div className="space-y-5">
      <LevelProgress title="Total" node={total} />
      {scope !== 'stem' && (
        <>
          <LevelProgress title={language ? languageName(language) : 'Languages'} node={languages} />
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <LevelProgress title="Listening" node={languages.listening} small />
            <LevelProgress title="Reading" node={languages.reading} small />
          </div>
        </>
      )}
      {scope !== 'languages' && (
        <>
          <LevelProgress title="STEM" node={stem} />
          {subjects.length > 0 && (
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {subjects.map(({ _id: id, name }) => (
                <LevelProgress key={id} title={name} node={stem.topics[id]} small />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
