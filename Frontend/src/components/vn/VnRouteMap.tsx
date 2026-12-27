import { useMemo, useState } from 'react';
import { Check, EyeOff } from 'lucide-react';
import type { VnRouteActions } from '../../hooks/useVnRoutes';
import type { IVnRoute, IVnRoutesResponse } from '../../types';
import { NODE_HEIGHT, NODE_WIDTH, routeMap } from '../../utils/routeMap';
import { isHiddenRoute, safeRouteLabel, vnRouteLabel } from '../../utils/vnRoutes';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import VnRouteControls from './VnRouteControls';

interface VnRouteMapProps {
  data: IVnRoutesResponse;
  actions: VnRouteActions;
  showSpoilers: boolean;
  loggedIn: boolean;
}

/** The routes with lines to the ones that they open. A press on a route opens its details. */
export default function VnRouteMap({ data, actions, showSpoilers, loggedIn }: VnRouteMapProps) {
  const { routes, nextRouteId } = data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const map = useMemo(() => routeMap(routes), [routes]);
  const selected = routes.find((route) => route._id === selectedId) ?? null;
  const isShown = (route: IVnRoute) => showSpoilers || shown.has(route._id);

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Route map</h2>
      <div className="overflow-x-auto pb-2">
        <div className="relative" style={{ width: map.width, height: map.height }}>
          <svg className="absolute inset-0" width={map.width} height={map.height} aria-hidden="true">
            {map.lines.map((line) => (
              <path
                key={line.key}
                d={line.path}
                fill="none"
                strokeWidth={2}
                className={line.isDone ? 'stroke-success' : 'stroke-base-content/40'}
              />
            ))}
          </svg>
          <ul>
            {map.nodes.map(({ route, x, y }) => {
              const isHidden = isHiddenRoute(route) && !isShown(route);
              const look = route.completedByMe
                ? 'border-success bg-success text-success-content'
                : route._id === nextRouteId
                  ? 'border-primary bg-base-100'
                  : 'border-base-300 bg-base-100';
              return (
                <li key={route._id} className="absolute" style={{ left: x, top: y }}>
                  <button
                    type="button"
                    className={`flex cursor-pointer items-center gap-2 rounded-box border-2 px-3 text-left text-sm font-medium ${look}`}
                    style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
                    onClick={() => setSelectedId(route._id)}
                  >
                    {route.completedByMe && <Check className="h-4 w-4 shrink-0" aria-label="Finished" />}
                    {isHidden && <EyeOff className="h-4 w-4 shrink-0" />}
                    <span className="truncate">{safeRouteLabel(route, isShown(route))}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <Modal
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected ? safeRouteLabel(selected, isShown(selected)) : undefined}
      >
        {selected && isHiddenRoute(selected) && !isShown(selected) ? (
          <Button onClick={() => setShown(new Set(shown).add(selected._id))}>Show this route</Button>
        ) : (
          selected && (
            <div className="flex flex-col gap-4">
              <VnRouteControls key={selected._id} route={selected} actions={actions} loggedIn={loggedIn} />
              <OpensAfter route={selected} routes={routes} actions={actions} isShown={isShown} />
            </div>
          )
        )}
      </Modal>
    </section>
  );
}

function OpensAfter({ route, routes, actions, isShown }: {
  route: IVnRoute;
  routes: IVnRoute[];
  actions: VnRouteActions;
  isShown: (route: IVnRoute) => boolean;
}) {
  const toggle = (id: string) => {
    const after = route.after.includes(id) ? route.after.filter((other) => other !== id) : [...route.after, id];
    actions.update.mutate({ route, changes: { after } });
  };
  return (
    <fieldset className="flex flex-col gap-1" disabled={actions.update.isPending}>
      <legend className="mb-1 font-semibold">Opens after</legend>
      {routes
        .filter((other) => other._id !== route._id)
        .map((other) => (
          <label key={other._id} className="flex cursor-pointer items-center gap-3 py-1">
            <input
              type="checkbox"
              className="checkbox checkbox-primary checkbox-sm"
              checked={route.after.includes(other._id)}
              onChange={() => toggle(other._id)}
            />
            <span className="text-sm">{isShown(other) ? vnRouteLabel(other) : safeRouteLabel(other)}</span>
          </label>
        ))}
    </fieldset>
  );
}
