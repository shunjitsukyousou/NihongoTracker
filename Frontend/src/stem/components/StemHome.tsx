import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getStemLogsFn } from '../../api/stemApi';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { useStemResources, useStemTopics } from '../queries';
import { RECENT_LOGS } from '../filters';
import { stemKeys } from '../queryKeys';
import { activeResources } from '../resourceProgress';
import ActiveResources from './ActiveResources';
import NewResourceButton from './NewResourceButton';
import StartTimerButton from './StartTimerButton';
import StemLogCard from './StemLogCard';
import StemGoals, { GoalTiles } from './StemGoals';
import StemLevels from './StemLevels';
import StudyNumbers from './StudyNumbers';

function useStemHome() {
  const resources = useStemResources();
  const logs = useQuery({ queryKey: stemKeys.logs(RECENT_LOGS), queryFn: () => getStemLogsFn(RECENT_LOGS) });
  const failed = [resources, logs].find((query) => query.isError && !query.data);
  return {
    resources: resources.data,
    logs: logs.data?.logs,
    isNew: resources.data?.length === 0 && logs.data?.total === 0,
    error: failed && (
      <QueryError
        error={failed.error}
        onRetry={() => void failed.refetch()}
        retrying={failed.isFetching}
      />
    ),
  };
}

function FirstUse() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-8 text-center">
      <p className="text-base-content/70">No STEM study yet</p>
      <div className="flex flex-wrap justify-center gap-2">
        <NewResourceButton label="Add a resource" />
        <Link to="/stem/log" className="btn">
          Log without a resource
        </Link>
      </div>
    </div>
  );
}

function Part({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link to={to} className={BTN.action} aria-label={`See all: ${title}`}>
          See all
        </Link>
      </div>
      {children}
    </section>
  );
}

/** The STEM side of Home, and the first STEM screen. */
export default function StemHome({ onHome = false }: { onHome?: boolean }) {
  const { resources, logs, isNew, error } = useStemHome();
  const { tree } = useStemTopics();
  const active = activeResources(resources ?? [], 6);

  if (error) return error;
  if (!resources || !logs)
    return (
      <div className="space-y-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  return (
    <div className="space-y-6">
      {onHome && (
        <div className="space-y-2">
          <StartTimerButton className="btn" />
        </div>
      )}
      {isNew ? (
        <div className="surface">
          <FirstUse />
        </div>
      ) : (
        <>
          <StemLevels />
          <StudyNumbers boxClass="surface" wide />
          <StemGoals />
          <Part title="Active resources" to="/stem/resources">
            {active.length ? (
              <div className="surface overflow-hidden">
                <ActiveResources resources={active} />
              </div>
            ) : (
              <div className="surface flex flex-col items-center gap-3 px-4 py-8 text-center">
                <p className="text-base-content/70">No active resources</p>
                <NewResourceButton label="Add a resource" />
              </div>
            )}
          </Part>
          {logs.length > 0 && (
            <Part title="Recent logs" to="/stem/logs">
              <ul className="space-y-3">
                {logs.map((log) => (
                  <li key={log._id}>
                    <StemLogCard log={log} tree={tree} />
                  </li>
                ))}
              </ul>
            </Part>
          )}
        </>
      )}
    </div>
  );
}

/** The short STEM part of Home, above the language part. */
export function StemBlock() {
  const { resources, logs, isNew, error } = useStemHome();
  const active = activeResources(resources ?? [], 3);
  return (
    <section className="surface space-y-4 p-4 sm:p-5" aria-label="STEM">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">STEM</h2>
        <div className="flex gap-2">
          <StartTimerButton className={BTN.action} />
          <Link to="/stem" className={BTN.action} aria-label="Open STEM">
            Open
          </Link>
        </div>
      </div>
      {error ??
        (!resources || !logs ? (
          <div className="skeleton h-28 rounded-box" />
        ) : isNew ? (
          <FirstUse />
        ) : (
          <div className="space-y-4">
            <div className={active.length ? 'grid items-start gap-4 lg:grid-cols-2' : undefined}>
              <StudyNumbers boxClass="surface-muted" />
              {active.length > 0 && (
                <div className="surface-muted overflow-hidden">
                  <ActiveResources resources={active} />
                </div>
              )}
            </div>
            <GoalTiles boxClass="surface-muted" />
          </div>
        ))}
    </section>
  );
}
