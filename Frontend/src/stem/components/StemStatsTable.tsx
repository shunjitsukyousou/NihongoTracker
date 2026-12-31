import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatsCard } from '../../components/stats/StatsParts';
import Button from '../../components/ui/Button';
import MathText from '../../components/ui/MathText';

const SHOWN_ROWS = 8;

interface Row {
  id: string;
  to: string;
  name: string;
  facts: (string | false)[];
}

/** A list with a link and some facts in each row. It shows nothing without rows. */
export default function StemStatsTable({ title, rows }: { title: string; rows: Row[] }) {
  const [showAll, setShowAll] = useState(false);
  if (!rows.length) return null;
  const shown = showAll ? rows : rows.slice(0, SHOWN_ROWS);
  return (
    <StatsCard title={title}>
      <ul className="divide-y divide-base-300/60">
        {shown.map(({ id, to, name, facts }) => (
          <li key={id} className="py-2">
            <Link to={to} className="text-sm font-medium break-words hover:underline">
              <MathText text={name} />
            </Link>
            <p className="text-xs break-words text-base-content/70 tabular-nums">{facts.filter(Boolean).join(' · ')}</p>
          </li>
        ))}
      </ul>
      {shown.length < rows.length && (
        <Button size="sm" onClick={() => setShowAll(true)}>
          Show all ({rows.length})
        </Button>
      )}
    </StatsCard>
  );
}
