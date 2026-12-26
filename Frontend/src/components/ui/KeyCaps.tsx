import { keyCaps, type ListedKey } from '../../utils/keys';

export function KeyCaps({ of }: { of: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {keyCaps(of).map((cap) => (
        <kbd key={cap} className="kbd kbd-xs">
          {cap}
        </kbd>
      ))}
    </span>
  );
}

/** The line below a screen that has keys of its own. */
export function KeyLine({ keys }: { keys: ListedKey[] }) {
  return (
    <p className="text-center text-xs text-base-content/70">
      Keys: {keys.map(({ key, name }) => `${keyCaps(key).join('+')} ${name.toLowerCase()}`).join(', ')}
    </p>
  );
}
