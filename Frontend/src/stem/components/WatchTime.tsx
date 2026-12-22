import { useState } from 'react';
import Button from '../../components/ui/Button';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { readSeconds } from '../logForm';

/** The time of a problem. A press opens two fields to change it. */
export default function WatchTime({ seconds, onSet }: { seconds: number; onSet: (seconds: number) => void }) {
  const [draft, setDraft] = useState<{ timeMinutes: string; timeSeconds: string } | null>(null);
  const [wrong, setWrong] = useState(false);
  if (!draft)
    return (
      <button
        type="button"
        className="cursor-pointer rounded-field px-4 py-1 font-mono text-5xl font-semibold tabular-nums hover:bg-base-200"
        aria-label={`Time: ${formatSessionTime(seconds)}. Change it`}
        onClick={() => setDraft({ timeMinutes: String(Math.floor(seconds / 60)), timeSeconds: String(seconds % 60) })}
      >
        {formatSessionTime(seconds)}
      </button>
    );
  const save = () => {
    const next = readSeconds(draft);
    setWrong(next === undefined);
    if (next === undefined) return;
    onSet(next ?? 0);
    setDraft(null);
  };
  return (
    <form
      className="flex flex-wrap items-center justify-center gap-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <input
        inputMode="numeric"
        aria-label="Minutes"
        autoFocus
        className="input w-20 focus:input-primary"
        value={draft.timeMinutes}
        onChange={(event) => setDraft({ ...draft, timeMinutes: event.target.value })}
      />
      min
      <input
        inputMode="numeric"
        aria-label="Seconds"
        className="input w-20 focus:input-primary"
        value={draft.timeSeconds}
        onChange={(event) => setDraft({ ...draft, timeSeconds: event.target.value })}
      />
      s
      <Button type="submit">Set</Button>
      {wrong && (
        <p role="alert" className="w-full text-center text-error">
          Enter a time of at most one day.
        </p>
      )}
    </form>
  );
}
