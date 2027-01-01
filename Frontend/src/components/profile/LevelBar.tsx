import type { LevelNode } from '../../api/levelsApi';

/** The way to the next level. */
export default function LevelBar({ name, node: { xp, level, levelXp, nextLevelXp }, className }: { name: string; node: LevelNode; className: string }) {
  return (
    <progress
      className={className}
      aria-label={`${name}: progress to level ${level + 1}`}
      value={Math.max(0, Math.round(xp) - levelXp)}
      max={nextLevelXp - levelXp}
    />
  );
}
