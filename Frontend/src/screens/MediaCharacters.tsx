import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Headphones, Plus } from 'lucide-react';
import { getVnVoicesFn } from '../api/vnRoutesApi';
import { useUserDataStore } from '../store/userData';
import {
  useVnEndings,
  useVnRoutes,
  VN_ROUTE_BADGE,
  VN_ROUTE_TYPES,
  VN_SPOILER_LEVELS,
} from '../hooks/useVnRoutes';
import VnCharacterModal from '../components/vn/VnCharacterModal';
import {
  VnEndingBadges,
  VnEndingFormModal,
  VnEndingsSection,
} from '../components/vn/VnEndings';
import { confirmDialog } from '../utils/confirmDialog';
import VnPlayOrder from '../components/vn/VnPlayOrder';
import VnRouteMap from '../components/vn/VnRouteMap';
import VnRouteControls from '../components/vn/VnRouteControls';
import { vnRouteLabel } from '../utils/vnRoutes';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Spinner';
import QueryError from '../components/ui/QueryError';
import DropdownSelect from '../components/ui/DropdownSelect';
import type {
  IVnCharacter,
  IVnEnding,
  IVnEndingGroup,
  IVnRoute,
  OutletMediaContextType,
  VnCharacterRole,
  VnRouteType,
} from '../types';
import { plural } from '../utils/plural';
import { heardTitles } from '../utils/voices';
import { ROUTE_TYPE_LABELS, SPOILER_LEVEL_LABELS } from '../constants/labels';

const CHARACTERS_GROUPS_LABELS = {
  main: 'Protagonist',
  primary: 'Main characters',
  side: 'Side characters',
  appears: 'Also appear',
};

const ROLE_ORDER: VnCharacterRole[] = ['main', 'primary', 'side', 'appears'];

/** The route that the card of a character shows: the first one that the owner added. */
function firstRoute(routes: IVnRoute[]): IVnRoute | undefined {
  return routes.reduce<IVnRoute | undefined>(
    (first, route) => (first && first.createdAt <= route.createdAt ? first : route),
    undefined
  );
}

export default function MediaCharacters() {
  const { mediaDocument } = useOutletContext<OutletMediaContextType>();
  const { user } = useUserDataStore();
  const loggedIn = Boolean(user);
  const blurAdult = user?.settings?.blurAdultContent ?? true;
  const isVn = mediaDocument?.type === 'vn';
  const actions = useVnRoutes(isVn ? mediaDocument?.contentId : undefined);
  const { data, isLoading, isError, refetch } = actions.query;
  const endingActions = useVnEndings(isVn ? mediaDocument?.contentId : undefined);
  const endingsQuery = endingActions.query;
  // The page works without the voices, so an error only hides them.
  const voicesQuery = useQuery({
    queryKey: ['vnVoices', mediaDocument?.contentId],
    queryFn: () => getVnVoicesFn(mediaDocument!.contentId),
    enabled: isVn,
  });

  const [showSpoilers, setShowSpoilers] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [endingsOpen, setEndingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  /** The character that a new ending starts with. Undefined while the form is closed. */
  const [endingFormCharacter, setEndingFormCharacter] = useState<string | null | undefined>(
    undefined
  );
  const [draft, setDraft] = useState({ name: '', type: 'true' as VnRouteType, spoiler: 0 });
  const [nameError, setNameError] = useState<string | null>(null);

  const routesByCharacter = useMemo(() => {
    const map = new Map<string, IVnRoute[]>();
    for (const route of data?.routes ?? []) {
      if (!route.characterId) continue;
      map.set(route.characterId, [...(map.get(route.characterId) ?? []), route]);
    }
    return map;
  }, [data]);

  const endingsByCharacter = useMemo(() => {
    const map = new Map<string, IVnEndingGroup>();
    for (const group of endingsQuery.data?.groups ?? []) {
      if (group.characterId) map.set(group.characterId, group);
    }
    return map;
  }, [endingsQuery.data]);
  const vnEndings = endingsQuery.data?.groups.find((group) => group.characterId === null);

  const openEndingForm = (characterId: string | null) => {
    setSelectedId(null);
    setEndingFormCharacter(characterId);
  };

  const deleteEnding = async (ending: IVnEnding) => {
    const confirmed = await confirmDialog(`Delete the ending ${ending.name}?`, {
      destructive: true,
      confirmLabel: 'Delete ending',
    });
    if (confirmed) endingActions.remove.mutate(ending._id);
  };

  const openCharacter = (characterId: string, withEndings: boolean) => {
    setEndingsOpen(withEndings);
    setSelectedId(characterId);
  };

  if (mediaDocument && !isVn) return <Navigate to=".." replace />;
  if (isLoading || !mediaDocument) return <PageLoader />;

  const characters = data?.characters ?? [];
  const visible = characters.filter((entry) => showSpoilers || entry.spoiler === 0);
  const hiddenCount = characters.length - visible.length;
  const otherRoutes = (data?.routes ?? []).filter(
    (route) => !route.characterId && (showSpoilers || route.spoiler === 0)
  );
  const hiddenRoutes =
    (data?.routes ?? []).filter((route) => !route.characterId).length - otherRoutes.length;
  const allRoutes = data?.routes ?? [];
  const finished = allRoutes.filter((route) => route.completedByMe).length;
  const selected = characters.find((entry) => entry.characterId === selectedId) ?? null;

  const submitRoute = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setNameError('Enter a route name');
      return;
    }
    setNameError(null);
    actions.create.mutate(
      { name: draft.name.trim(), type: draft.type, spoiler: draft.spoiler },
      {
        onSuccess: () => {
          setAddOpen(false);
          setDraft({ name: '', type: 'true', spoiler: 0 });
        },
      }
    );
  };

  const renderCard = (character: IVnCharacter) => {
    const route = firstRoute(routesByCharacter.get(character.characterId) ?? []);
    const hasRoute = route && (showSpoilers || route.spoiler === 0);
    const endings = endingsByCharacter.get(character.characterId);
    const heard = heardTitles(voicesQuery.data?.[character.characterId], showSpoilers);
    return (
      <li key={character.characterId} className="flex flex-col gap-1">
        <button
          type="button"
          className="group flex w-full flex-col gap-2 text-left"
          onClick={() => openCharacter(character.characterId, false)}
        >
          <div className="relative aspect-3/4 w-full overflow-hidden rounded-box bg-base-300">
            {character.image ? (
              <img
                src={character.image}
                alt=""
                loading="lazy"
                className={`size-full object-cover object-top transition-transform group-hover:scale-105 ${
                  blurAdult && character.isAdultImage ? 'blur-md' : ''
                }`}
              />
            ) : (
              <div className="flex size-full items-center justify-center text-3xl text-base-content/70">
                {character.name.slice(0, 1)}
              </div>
            )}
            {hasRoute && (
              <span className={`absolute left-2 top-2 ${VN_ROUTE_BADGE[route.type]}`}>
                {ROUTE_TYPE_LABELS[route.type]}
              </span>
            )}
            {hasRoute && route.completedByMe && (
              <span
                className="badge badge-success badge-sm absolute right-2 top-2"
                title="Finished"
              >
                <Check className="w-3 h-3" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{character.name}</p>
            {character.original && (
              <p className="truncate text-xs text-base-content/70">{character.original}</p>
            )}
            {heard > 0 && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-base-content/70">
                <Headphones className="h-3 w-3 shrink-0" aria-hidden="true" />
                Heard in {heard} {plural(heard, 'title', 'titles')}
              </p>
            )}
          </div>
        </button>
        {endings && (
          <button
            type="button"
            className="w-fit text-left"
            aria-label={`Endings of ${character.name}`}
            onClick={() => openCharacter(character.characterId, true)}
          >
            <VnEndingBadges counts={endings.counts} />
          </button>
        )}
      </li>
    );
  };

  return (
    <main className="container mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Characters</h1>
          {loggedIn && allRoutes.length > 0 && (
            <p className="text-sm text-base-content/70">
              {`You finished ${finished} of ${allRoutes.length} routes`}
            </p>
          )}
        </div>
        <Button
          size="sm"
          appearance="ghost"
          aria-pressed={showSpoilers}
          onClick={() => setShowSpoilers((value) => !value)}
        >
          {showSpoilers ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          {showSpoilers ? 'Hide spoilers' : 'Show spoilers'}
        </Button>
      </div>

      {isError && <QueryError onRetry={() => refetch()} />}

      {data && characters.length === 0 && (
        <p className="text-base-content/70">VNDB has no characters for this visual novel.</p>
      )}

      <div className="flex flex-col gap-8">
        {data && data.routes.length > 1 && (
          <>
            <VnPlayOrder data={data} actions={actions} showSpoilers={showSpoilers} />
            <VnRouteMap data={data} actions={actions} showSpoilers={showSpoilers} loggedIn={loggedIn} />
          </>
        )}

        {ROLE_ORDER.map((role) => {
          const group = visible.filter((entry) => entry.role === role);
          if (group.length === 0) return null;
          return (
            <section key={role}>
              <h2 className="mb-3 text-lg font-semibold">
                {CHARACTERS_GROUPS_LABELS[role]}
              </h2>
              <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {group.map(renderCard)}
              </ul>
            </section>
          );
        })}

        {hiddenCount > 0 && (
          <p className="text-sm text-base-content/70">
            {`${hiddenCount} ${plural(hiddenCount, 'character is hidden because it is a spoiler', 'characters are hidden because they are spoilers')}.`}
          </p>
        )}

        {data && (otherRoutes.length > 0 || hiddenRoutes > 0 || loggedIn) && (
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Other routes</h2>
              {loggedIn && (
                <Button size="sm" appearance="outline" onClick={() => setAddOpen(true)}>
                  <Plus className="w-4 h-4" />
                  Add route
                </Button>
              )}
            </div>
            {otherRoutes.length === 0 && (
              <p className="text-sm text-base-content/70">Routes that do not belong to one character, like an after story, go here.</p>
            )}
            <ul className="flex flex-col divide-y divide-base-300">
              {otherRoutes.map((route) => (
                <li key={route._id} className="flex flex-col gap-2 py-3">
                  <p className="font-medium">{vnRouteLabel(route)}</p>
                  <VnRouteControls route={route} actions={actions} loggedIn={loggedIn} />
                </li>
              ))}
            </ul>
            {hiddenRoutes > 0 && (
              <p className="mt-2 text-sm text-base-content/70">
                {`${hiddenRoutes} ${plural(hiddenRoutes, 'route is hidden because it is a spoiler', 'routes are hidden because they are spoilers')}.`}
              </p>
            )}
          </section>
        )}

        {endingsQuery.data && (vnEndings || loggedIn) && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Endings</h2>
              {loggedIn && (
                <Button size="sm" appearance="outline" onClick={() => openEndingForm(null)}>
                  <Plus className="w-4 h-4" />
                  Add ending
                </Button>
              )}
            </div>
            {vnEndings && (
              <VnEndingsSection
                group={vnEndings}
                title="Other endings"
                showSpoilers={showSpoilers}
                onDelete={loggedIn ? deleteEnding : undefined}
              />
            )}
          </section>
        )}

        <p className="text-xs text-base-content/70">Character data from VNDB.</p>
      </div>

      <VnCharacterModal
        key={selected?.characterId}
        character={selected}
        routes={selected ? (routesByCharacter.get(selected.characterId) ?? []) : []}
        endings={selected ? endingsByCharacter.get(selected.characterId) : undefined}
        voices={selected ? voicesQuery.data?.[selected.characterId] : undefined}
        endingsOpen={endingsOpen}
        onAddEnding={loggedIn ? openEndingForm : undefined}
        onDeleteEnding={loggedIn ? deleteEnding : undefined}
        actions={actions}
        loggedIn={loggedIn}
        showSpoilers={showSpoilers}
        blurAdult={blurAdult}
        onClose={() => setSelectedId(null)}
      />

      {endingFormCharacter !== undefined && (
        <VnEndingFormModal
          open
          onClose={() => setEndingFormCharacter(undefined)}
          characters={characters}
          defaultCharacterId={endingFormCharacter}
          actions={endingActions}
        />
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a route"
        actions={
          <>
            <Button appearance="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="vn-route-form"
              loading={actions.create.isPending}
            >
              Add route
            </Button>
          </>
        }
      >
        <form id="vn-route-form" className="flex flex-col gap-3" onSubmit={submitRoute} noValidate>
          <Field label="Route name" error={nameError} required>
            {(id) => (
              <input
                id={id}
                className="input w-full focus:input-primary"
                maxLength={80}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            )}
          </Field>
          <Field label="Route type">
            <DropdownSelect
              className="select w-full"
              value={draft.type}
              onChange={(event) =>
                setDraft({ ...draft, type: event.target.value as VnRouteType })
              }
            >
              {VN_ROUTE_TYPES.map((value) => (
                <option key={value} value={value}>
                  {ROUTE_TYPE_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          </Field>
          <Field label="Spoiler">
            <DropdownSelect
              className="select w-full"
              value={draft.spoiler}
              onChange={(event) => setDraft({ ...draft, spoiler: Number(event.target.value) })}
            >
              {VN_SPOILER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {SPOILER_LEVEL_LABELS[level]}
                </option>
              ))}
            </DropdownSelect>
          </Field>
        </form>
      </Modal>
    </main>
  );
}
