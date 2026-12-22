import LevelProgress from '../../components/LevelProgress';
import { useLevels } from '../../hooks/useLevels';
import { useStemTopics } from '../queries';

/** The STEM level, and the level of each subject that has XP. */
export default function StemLevels() {
  const { data } = useLevels();
  const { tree } = useStemTopics();
  if (!data?.stem.xp) return null;
  const { topics } = data.stem;
  const subjects = tree.below(null).filter(({ _id: id }) => topics[id]);
  return (
    <section className="surface space-y-4 p-4 sm:p-5" aria-label="STEM level">
      <LevelProgress title="STEM" node={data.stem} />
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {subjects.map(({ _id: id, name }) => (
          <LevelProgress key={id} title={name} node={topics[id]} small />
        ))}
      </div>
    </section>
  );
}
