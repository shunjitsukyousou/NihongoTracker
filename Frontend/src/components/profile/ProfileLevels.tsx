import type { LevelNode } from '../../api/levelsApi';
import { useLevels } from '../../hooks/useLevels';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useStemTopics } from '../../stem/queries';
import { languageName } from '../../utils/immersionLanguages';
import { numberText } from '../../utils/numberText';
import QueryError from '../ui/QueryError';
import LevelBar from './LevelBar';

/** The levels leave out a subject without XP. */
const NO_XP: LevelNode = { xp: 0, level: 0, levelXp: 0, nextLevelXp: 1 };

interface Part {
  id: string;
  name: string;
  node: LevelNode;
}

/** Each language with reading and listening, and STEM with its subjects. */
export default function ProfileLevels() {
  const { data, isError, error, isFetching, refetch } = useLevels();
  const learned = useImmersionLanguages();
  const { tree } = useStemTopics();
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-20 rounded-box" />
    );
  const { languages, stem } = data;
  const { byLanguage } = languages;
  const codes = [...learned, ...Object.keys(byLanguage).filter((code) => !learned.includes(code))];
  const subjects = tree.below(null).map(({ _id: id, name }) => ({ id, name, node: stem.topics[id] ?? NO_XP }));
  return (
    <section className="flex flex-wrap gap-x-9 gap-y-6" aria-label="Levels">
      {codes.map((code) => {
        // A language that was added a moment ago can be missing until the levels load again.
        const node = byLanguage[code];
        if (!node) return null;
        const name = languageName(code);
        const parts = [
          { id: 'reading', name: 'Reading', node: node.reading },
          { id: 'listening', name: 'Listening', node: node.listening },
        ];
        return <LevelGroup key={code} name={name} node={node} parts={parts} />;
      })}
      <LevelGroup isStem name="STEM" node={stem} parts={subjects} />
    </section>
  );
}

function LevelGroup({ name, node, parts, isStem = false }: { name: string; node: LevelNode; parts: Part[]; isStem?: boolean }) {
  const { xp, level, levelXp, nextLevelXp } = node;
  return (
    // STEM has more parts, so it gets more of the width. All groups then have the same height.
    <div className={isStem ? 'min-w-0 flex-[1.7_1_25rem]' : 'min-w-0 flex-[1_1_15rem]'}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="font-semibold tabular-nums">
          {name} <span className="ml-1">{level}</span>
        </h3>
        <span className="text-xs text-base-content/70 tabular-nums">
          {numberText(Math.max(0, Math.round(xp) - levelXp))} / {numberText(nextLevelXp - levelXp)} XP
        </span>
      </div>
      <LevelBar name={name} node={node} className={isStem ? 'progress progress-accent block h-2 w-full' : 'progress progress-primary block h-2 w-full'} />
      {parts.length > 0 && (
        <ul className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(5.625rem,1fr))] gap-x-3.5 gap-y-3">
          {parts.map((part) => (
            <li key={part.id} className="min-w-0">
              <div className="mb-1.5 flex justify-between gap-2 text-sm">
                <span className="truncate text-base-content/70">{part.name}</span>
                <span className="font-semibold tabular-nums">{part.node.level}</span>
              </div>
              <LevelBar
                name={isStem ? part.name : `${name} ${part.name.toLowerCase()}`}
                node={part.node}
                className={isStem ? 'progress progress-accent block h-1.5 w-full' : 'progress progress-primary block h-1.5 w-full'}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
